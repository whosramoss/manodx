import type { KnowledgeIndex, SemanticChunk } from './types';
import type { KnowledgeProvider } from './provider';
import { search, hybridSearch, hasEmbeddings, type SearchOptions, type SearchResult } from './search';

export interface QueryResult {
  answer: string;
  sources: SemanticChunk[];
  searchResults: Array<{ chunk: SemanticChunk; score: number }>;
}

export interface QueryOptions extends SearchOptions {
  includeAnswer?: boolean;
  maxContextLength?: number;
  systemPrompt?: string;
}

const DEFAULT_PROMPT = `You are a helpful documentation assistant. Answer the user's question based on the provided context. 

Guidelines:
- Only use information from the provided context
- If the answer is not in the context, say so
- Be concise but complete
- Include relevant code examples if present in the context
- Cite source files when helpful

Context:
`;

function buildContext(
  chunks: SemanticChunk[],
  maxLength: number = 8000
): string {
  const parts: string[] = [];
  let currentLength = 0;

  for (const chunk of chunks) {
    const header = `\n--- ${chunk.file} (${chunk.headingPath.join(' > ')}) ---\n`;
    const content = chunk.text;
    const section = header + content;

    if (currentLength + section.length > maxLength) {
      break;
    }

    parts.push(section);
    currentLength += section.length;
  }

  return parts.join('\n');
}

async function executeSearch(
  index: KnowledgeIndex,
  question: string,
  provider: KnowledgeProvider | undefined,
  searchOptions: SearchOptions
): Promise<SearchResult[]> {
  const canEmbed = provider && typeof provider.embed === 'function';
  const indexHasEmbeddings = hasEmbeddings(index);

  if (canEmbed && indexHasEmbeddings) {
    const questionEmbedding = await provider.embed!([question]);
    if (questionEmbedding.length > 0 && questionEmbedding[0].length > 0) {
      return hybridSearch(index, question, questionEmbedding[0], {
        limit: 10,
        ...searchOptions,
      });
    }
  }

  return search(index, question, {
    limit: 10,
    ...searchOptions,
  });
}

export async function query(
  index: KnowledgeIndex,
  question: string,
  provider?: KnowledgeProvider,
  options: QueryOptions = {}
): Promise<QueryResult> {
  const {
    includeAnswer = true,
    maxContextLength = 8000,
    systemPrompt = DEFAULT_PROMPT,
    ...searchOptions
  } = options;

  const searchResults = await executeSearch(index, question, provider, searchOptions);

  const sources = searchResults.map((r) => r.chunk);

  if (!provider || !includeAnswer) {
    return {
      answer: '',
      sources,
      searchResults: searchResults.map((r) => ({
        chunk: r.chunk,
        score: r.score,
      })),
    };
  }

  const context = buildContext(sources, maxContextLength);
  const prompt = `${systemPrompt}${context}\n\nQuestion: ${question}\n\nAnswer:`;

  let answer = '';
  for await (const token of provider.complete(prompt)) {
    answer += token;
  }

  return {
    answer: answer.trim(),
    sources,
    searchResults: searchResults.map((r) => ({
      chunk: r.chunk,
      score: r.score,
    })),
  };
}

export async function* queryStream(
  index: KnowledgeIndex,
  question: string,
  provider: KnowledgeProvider,
  options: QueryOptions = {}
): AsyncIterable<{ type: 'token' | 'sources'; data: string | SemanticChunk[] }> {
  const {
    maxContextLength = 8000,
    systemPrompt = DEFAULT_PROMPT,
    ...searchOptions
  } = options;

  const searchResults = await executeSearch(index, question, provider, searchOptions);

  const sources = searchResults.map((r) => r.chunk);

  yield { type: 'sources', data: sources };

  const context = buildContext(sources, maxContextLength);
  const prompt = `${systemPrompt}${context}\n\nQuestion: ${question}\n\nAnswer:`;

  for await (const token of provider.complete(prompt)) {
    yield { type: 'token', data: token };
  }
}

export async function queryWithHistory(
  index: KnowledgeIndex,
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  provider: KnowledgeProvider,
  options: QueryOptions = {}
): Promise<QueryResult> {
  const conversationContext = history
    .map((msg) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
    .join('\n');

  const enhancedQuestion = conversationContext
    ? `Previous conversation:\n${conversationContext}\n\nCurrent question: ${question}`
    : question;

  return query(index, enhancedQuestion, provider, options);
}
