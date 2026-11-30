export type {
  SemanticChunk,
  SourcePosition,
  DocumentMetadata,
  IndexedDocument,
  KnowledgeIndex,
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

export type { KnowledgeProvider, ProviderId } from './provider';
export {
  OpenAIProvider,
  AnthropicProvider,
  GeminiProvider,
  OllamaProvider,
} from './provider';

export { createProvider, summarize, summarizeMany } from './summarize';

export type { ExportFormat, ExportOptions } from './export';
export { exportIndex } from './export';

export type { SearchResult, SearchOptions } from './search';
export {
  search,
  findRelated,
  getChunksByDocument,
  getChunksByRoute,
} from './search';

export type { QueryResult, QueryOptions } from './query';
export { query, queryStream, queryWithHistory } from './query';
