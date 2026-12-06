import type { KnowledgeIndex, SemanticChunk } from './types';
import { compileFilePattern } from './file-pattern';

export { compileFilePattern };

export interface SearchResult {
  chunk: SemanticChunk & { embedding?: number[] };
  score: number;
  highlights: string[];
}

export interface SearchOptions {
  limit?: number;
  threshold?: number;
  routePrefix?: string;
  filePattern?: string;
}

export interface VectorSearchOptions {
  limit?: number;
  threshold?: number;
  routePrefix?: string;
  filePattern?: string;
}

export interface HybridSearchOptions extends SearchOptions {
  alpha?: number;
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

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

function normalizeScores(scores: number[]): number[] {
  if (scores.length === 0) return [];

  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const range = max - min;

  if (range === 0) return scores.map(() => 0.5);

  return scores.map((s) => (s - min) / range);
}

type IndexedChunk = KnowledgeIndex['chunks'][number];

function hasChunkText(chunks: Array<{ text?: string }>): boolean {
  return chunks.some((chunk) => typeof chunk.text === 'string' && chunk.text.length > 0);
}

function compiledFilePattern(filePattern: string | undefined): RegExp | undefined {
  if (filePattern === undefined) return undefined;
  return compileFilePattern(filePattern);
}

function restrictChunks(
  chunks: IndexedChunk[],
  routePrefix: string | undefined,
  pattern: RegExp | undefined,
): IndexedChunk[] {
  return chunks.filter((chunk) => {
    if (routePrefix && !chunk.route.startsWith(routePrefix)) return false;
    if (pattern && !pattern.test(chunk.file)) return false;
    return true;
  });
}

export function search(
  index: KnowledgeIndex,
  query: string,
  options: SearchOptions = {}
): SearchResult[] {
  const { limit = 10, threshold = 0.1, routePrefix, filePattern } = options;
  const pattern = compiledFilePattern(filePattern);
  const chunks = restrictChunks(index.chunks, routePrefix, pattern);

  if (chunks.length === 0) {
    return [];
  }

  if (!hasChunkText(chunks)) {
    console.warn('[manodx] Index has no chunk text; lexical search is unavailable.');
    return [];
  }

  const queryTerms = tokenize(query);

  if (queryTerms.length === 0) {
    return [];
  }

  const allDocTerms = chunks.map((chunk) => tokenize(chunk.text ?? ''));
  const scores = allDocTerms.map((docTerms) => bm25Score(queryTerms, docTerms, allDocTerms));
  const best = Math.max(...scores, 0);
  const results: SearchResult[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const score = scores[i];
    const relative = best > 0 ? score / best : score;
    if (relative < threshold) continue;

    results.push({
      chunk: chunks[i],
      score,
      highlights: extractHighlights(chunks[i].text ?? '', queryTerms),
    });
  }

  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
}

export function vectorSearch(
  index: KnowledgeIndex,
  vector: number[],
  options: VectorSearchOptions = {}
): SearchResult[] {
  const { limit = 10, threshold = 0.2, routePrefix, filePattern } = options;
  const pattern = compiledFilePattern(filePattern);
  const chunks = restrictChunks(
    index.chunks.filter((chunk) => chunk.embedding && chunk.embedding.length > 0),
    routePrefix,
    pattern,
  );

  if (chunks.length === 0) {
    return [];
  }

  const results: SearchResult[] = [];

  for (const chunk of chunks) {
    const score = cosineSimilarity(vector, chunk.embedding!);

    if (score >= threshold) {
      results.push({
        chunk,
        score,
        highlights: [],
      });
    }
  }

  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
}

export function hybridSearch(
  index: KnowledgeIndex,
  queryText: string,
  vector: number[],
  options: HybridSearchOptions = {}
): SearchResult[] {
  const { limit = 10, threshold = 0.1, alpha = 0.5, routePrefix, filePattern } = options;
  const pattern = compiledFilePattern(filePattern);
  const chunks = restrictChunks(index.chunks, routePrefix, pattern);

  if (chunks.length === 0) {
    return [];
  }

  const queryTerms = tokenize(queryText);
  const allDocTerms = chunks.map((chunk) => tokenize(chunk.text ?? ''));

  const bm25Scores: number[] = [];
  const cosineScores: number[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const docTerms = allDocTerms[i];

    const bm25 = queryTerms.length > 0 ? bm25Score(queryTerms, docTerms, allDocTerms) : 0;
    bm25Scores.push(bm25);

    const cosine = chunk.embedding && chunk.embedding.length > 0
      ? cosineSimilarity(vector, chunk.embedding)
      : 0;
    cosineScores.push(cosine);
  }

  const normalizedBm25 = normalizeScores(bm25Scores);
  const normalizedCosine = normalizeScores(cosineScores);

  const results: SearchResult[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const hasEmbedding = chunk.embedding && chunk.embedding.length > 0;

    const score = hasEmbedding
      ? alpha * normalizedBm25[i] + (1 - alpha) * normalizedCosine[i]
      : alpha * normalizedBm25[i];

    if (score >= threshold) {
      results.push({
        chunk,
        score,
        highlights: extractHighlights(chunk.text ?? '', queryTerms),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
}

export function hasEmbeddings(index: KnowledgeIndex): boolean {
  return index.chunks.some((c) => c.embedding && c.embedding.length > 0);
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
