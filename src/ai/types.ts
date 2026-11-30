export interface SourcePosition {
  startLine: number;
  endLine: number;
}

export interface SemanticChunk {
  id: string;
  file: string;
  route: string;
  headingPath: string[];
  text: string;
  position: SourcePosition;
}

export interface DocumentMetadata {
  title: string;
  summary: string;
  tags: string[];
  topics: string[];
  category: string;
  entities: string[];
  file: string;
  route: string;
}

export interface IndexedDocument {
  file: string;
  route: string;
  metadata: DocumentMetadata;
}

export interface KnowledgeIndex {
  version: 1;
  generatedAt: string;
  documents: IndexedDocument[];
  chunks: Array<SemanticChunk & { embedding?: number[] }>;
}
