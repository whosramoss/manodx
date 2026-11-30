import type { KnowledgeIndex, SemanticChunk } from './types';

export interface SearchResult {
  chunk: SemanticChunk;
  score: number;
  highlights: string[];
}

export interface SearchOptions {
  limit?: number;
  threshold?: number;
  routePrefix?: string;
  filePattern?: string;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function termFrequency(terms: string[], term: string): number {
  const count = terms.filter((t) => t === term).length;
  return count / terms.length;
}

function inverseDocumentFrequency(
  term: string,
  documentTerms: string[][]
): number {
  const docsWithTerm = documentTerms.filter((terms) =>
    terms.includes(term)
  ).length;

  if (docsWithTerm === 0) return 0;

  return Math.log(documentTerms.length / docsWithTerm);
}

function bm25Score(
  queryTerms: string[],
  docTerms: string[],
  allDocTerms: string[][],
  k1: number = 1.5,
  b: number = 0.75
): number {
  const avgDocLength =
    allDocTerms.reduce((sum, t) => sum + t.length, 0) / allDocTerms.length;

  let score = 0;

  for (const term of queryTerms) {
    const tf = termFrequency(docTerms, term);
    const idf = inverseDocumentFrequency(term, allDocTerms);

    const numerator = tf * (k1 + 1);
    const denominator = tf + k1 * (1 - b + b * (docTerms.length / avgDocLength));

    score += idf * (numerator / denominator);
  }

  return score;
}

function extractHighlights(
  text: string,
  queryTerms: string[],
  contextChars: number = 50
): string[] {
  const highlights: string[] = [];
  const lowerText = text.toLowerCase();

  for (const term of queryTerms) {
    let idx = 0;
    while ((idx = lowerText.indexOf(term, idx)) !== -1) {
      const start = Math.max(0, idx - contextChars);
      const end = Math.min(text.length, idx + term.length + contextChars);

      let highlight = text.slice(start, end);
      if (start > 0) highlight = '...' + highlight;
      if (end < text.length) highlight = highlight + '...';

      highlights.push(highlight);
      idx += term.length;

      if (highlights.length >= 3) break;
    }

    if (highlights.length >= 3) break;
  }

  return highlights;
}

export function search(
  index: KnowledgeIndex,
  query: string,
  options: SearchOptions = {}
): SearchResult[] {
  const { limit = 10, threshold = 0.1, routePrefix, filePattern } = options;

  let chunks = index.chunks;

  if (routePrefix) {
    chunks = chunks.filter((c) => c.route.startsWith(routePrefix));
  }

  if (filePattern) {
    const pattern = new RegExp(filePattern, 'i');
    chunks = chunks.filter((c) => pattern.test(c.file));
  }

  if (chunks.length === 0) {
    return [];
  }

  const queryTerms = tokenize(query);

  if (queryTerms.length === 0) {
    return [];
  }

  const allDocTerms = chunks.map((c) => tokenize(c.text));
  const results: SearchResult[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const docTerms = allDocTerms[i];
    const score = bm25Score(queryTerms, docTerms, allDocTerms);

    if (score >= threshold) {
      results.push({
        chunk,
        score,
        highlights: extractHighlights(chunk.text, queryTerms),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
}

export function findRelated(
  index: KnowledgeIndex,
  chunk: SemanticChunk,
  limit: number = 5
): SearchResult[] {
  const query = chunk.headingPath.join(' ');

  const results = search(index, query, {
    limit: limit + 1,
    threshold: 0.05,
  });

  return results.filter((r) => r.chunk.id !== chunk.id).slice(0, limit);
}

export function getChunksByDocument(
  index: KnowledgeIndex,
  file: string
): SemanticChunk[] {
  return index.chunks
    .filter((c) => c.file === file)
    .sort((a, b) => a.position.startLine - b.position.startLine);
}

export function getChunksByRoute(
  index: KnowledgeIndex,
  route: string
): SemanticChunk[] {
  return index.chunks
    .filter((c) => c.route === route)
    .sort((a, b) => a.position.startLine - b.position.startLine);
}
