export type {
  SemanticChunk,
  SourcePosition,
  DocumentMetadata,
  IndexedDocument,
  KnowledgeIndex,
  SectionSummary,
  EvalCase,
  EvalCaseResult,
  EvalReport,
} from './types';

export { normalizeMarkdown } from './normalize';

export { chunkDocument, type ChunkOptions } from './chunk';

export { extractMetadata } from './metadata';

export {
  buildIndex,
  loadIndex,
  getDefaultIndexPath,
  indexExists,
  type BuildIndexOptions,
} from './index-builder';

export { parseKnowledgeIndex, parseEvalCases } from './schema';

export type { KnowledgeProvider, ProviderId } from './provider';
export {
  OpenAIProvider,
  AnthropicProvider,
  GeminiProvider,
  OllamaProvider,
} from './provider';

export { createProvider, summarize, summarizeMany, summarizeSections } from './summarize';

export type { ExportFormat, ExportOptions } from './export';
export { exportIndex } from './export';

export type { SearchResult, SearchOptions, VectorSearchOptions, HybridSearchOptions } from './search';
export {
  search,
  vectorSearch,
  hybridSearch,
  hasEmbeddings,
  findRelated,
  getChunksByDocument,
  getChunksByRoute,
  compileFilePattern,
} from './search';

export type { QueryResult, QueryOptions, ConversationTurn } from './query';
export { query, queryStream, queryWithHistory } from './query';
export { groundAnswer } from './ground';

export { evaluate, type EvaluateOptions } from './evaluate';
