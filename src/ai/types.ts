export interface SourcePosition {
  startLine: number;
  endLine: number;
}

export interface SemanticChunk {
  id: string;
  file: string;
  route: string;
  headingPath: string[];
  text?: string;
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

export interface SectionSummary {
  headingPath: string[];
  summary: string;
  position: SourcePosition;
}

export interface IndexedDocument {
  file: string;
  route: string;
  metadata: DocumentMetadata;
  sectionSummaries?: SectionSummary[];
}

export interface KnowledgeIndex {
  version: 1;
  generatedAt: string;
  documents: IndexedDocument[];
  chunks: Array<SemanticChunk & { embedding?: number[] }>;
}

export interface EvalCase {
  question: string;
  expectedFiles?: string[];
  expectedHeadings?: string[];
}

export interface EvalCaseResult {
  question: string;
  hit: boolean;
  reciprocalRank: number;
  top: Array<{ file: string; headingPath: string[]; score: number }>;
}

export interface EvalReport {
  cases: number;
  hits: number;
  hitRate: number;
  mrr: number;
  results: EvalCaseResult[];
}
