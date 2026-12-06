import type { KnowledgeIndex, EvalCase, EvalCaseResult, EvalReport } from './types';
import type { KnowledgeProvider } from './provider';
import { search, hybridSearch, hasEmbeddings } from './search';
import { MAX_QUESTION_CHARS } from './limits';

export interface EvaluateOptions {
  limit?: number;
}

function matchesExpected(
  chunk: { file: string; headingPath: string[] },
  expectedFiles?: string[],
  expectedHeadings?: string[]
): boolean {
  if (expectedFiles && expectedFiles.length > 0) {
    if (!expectedFiles.includes(chunk.file)) {
      return false;
    }
  }

  if (expectedHeadings && expectedHeadings.length > 0) {
    const hasMatchingHeading = chunk.headingPath.some((h) =>
      expectedHeadings.some((exp) => h.toLowerCase().includes(exp.toLowerCase()))
    );
    if (!hasMatchingHeading) {
      return false;
    }
  }

  return true;
}

export async function evaluate(
  index: KnowledgeIndex,
  cases: EvalCase[],
  provider?: KnowledgeProvider,
  options: EvaluateOptions = {}
): Promise<EvalReport> {
  const { limit = 5 } = options;

  if (cases.length === 0) {
    throw new Error('Evaluation requires at least one case');
  }

  for (const evalCase of cases) {
    if (evalCase.question.length > MAX_QUESTION_CHARS) {
      throw new Error(`Question exceeds ${MAX_QUESTION_CHARS} characters`);
    }
    if (!evalCase.expectedFiles?.length && !evalCase.expectedHeadings?.length) {
      throw new Error(
        `Invalid case: "${evalCase.question}" must have expectedFiles or expectedHeadings`
      );
    }
  }

  const results: EvalCaseResult[] = [];
  let totalHits = 0;
  let totalReciprocalRank = 0;

  const canEmbed = provider && typeof provider.embed === 'function';
  const indexHasEmbeddings = hasEmbeddings(index);
  const useHybrid = canEmbed && indexHasEmbeddings;

  for (const evalCase of cases) {
    let searchResults;

    if (useHybrid) {
      const questionEmbedding = await provider!.embed!([evalCase.question]);
      if (questionEmbedding.length > 0 && questionEmbedding[0].length > 0) {
        searchResults = hybridSearch(index, evalCase.question, questionEmbedding[0], {
          limit,
        });
      } else {
        searchResults = search(index, evalCase.question, { limit });
      }
    } else {
      searchResults = search(index, evalCase.question, { limit });
    }

    const top = searchResults.map((r) => ({
      file: r.chunk.file,
      headingPath: r.chunk.headingPath,
      score: r.score,
    }));

    let hit = false;
    let reciprocalRank = 0;

    for (let i = 0; i < top.length; i++) {
      const matches = matchesExpected(
        top[i],
        evalCase.expectedFiles,
        evalCase.expectedHeadings
      );

      if (matches) {
        hit = true;
        reciprocalRank = 1 / (i + 1);
        break;
      }
    }

    if (hit) {
      totalHits++;
    }
    totalReciprocalRank += reciprocalRank;

    results.push({
      question: evalCase.question,
      hit,
      reciprocalRank,
      top,
    });
  }

  const hitRate = totalHits / cases.length;
  const mrr = totalReciprocalRank / cases.length;

  return {
    cases: cases.length,
    hits: totalHits,
    hitRate,
    mrr,
    results,
  };
}
