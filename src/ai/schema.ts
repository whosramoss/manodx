import type {
  DocumentMetadata,
  EvalCase,
  IndexedDocument,
  KnowledgeIndex,
  SectionSummary,
  SemanticChunk,
  SourcePosition,
} from './types';

import { MAX_QUESTION_CHARS } from './limits';

export function parseKnowledgeIndex(value: unknown): KnowledgeIndex {
  if (!isRecord(value)) {
    throw new Error('Invalid index: expected an object');
  }
  if (value.version !== 1) {
    throw new Error('Invalid index: version must be 1');
  }

  const generatedAt = requireString(value.generatedAt, 'generatedAt');
  if (!Array.isArray(value.documents) || !Array.isArray(value.chunks)) {
    throw new Error('Invalid index: documents and chunks must be arrays');
  }

  return {
    version: 1,
    generatedAt,
    documents: value.documents.map((item, i) => parseDocument(item, i)),
    chunks: value.chunks.map((item, i) => parseChunk(item, i)),
  };
}

export function parseEvalCases(value: unknown): EvalCase[] {
  if (!Array.isArray(value)) {
    throw new Error('Invalid eval file: expected an array of cases');
  }

  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Invalid eval case ${index}: expected an object`);
    }

    if (typeof item.question !== 'string') {
      throw new Error(`Invalid eval case ${index}: question must be a string`);
    }
    if (item.question.length > MAX_QUESTION_CHARS) {
      throw new Error(
        `Invalid eval case ${index}: question exceeds ${MAX_QUESTION_CHARS} characters`,
      );
    }

    const expectedFiles = optionalStringArray(item.expectedFiles, index, 'expectedFiles');
    const expectedHeadings = optionalStringArray(
      item.expectedHeadings,
      index,
      'expectedHeadings',
    );
    const hasFiles = expectedFiles !== undefined && expectedFiles.length > 0;
    const hasHeadings = expectedHeadings !== undefined && expectedHeadings.length > 0;
    if (!hasFiles && !hasHeadings) {
      throw new Error(
        `Invalid eval case ${index}: expectedFiles or expectedHeadings is required`,
      );
    }

    return {
      question: item.question,
      ...(hasFiles ? { expectedFiles } : {}),
      ...(hasHeadings ? { expectedHeadings } : {}),
    };
  });
}

function parseDocument(value: unknown, index: number): IndexedDocument {
  if (!isRecord(value)) {
    throw new Error(`Invalid index: document ${index} must be an object`);
  }

  const document: IndexedDocument = {
    file: requireRelativeFile(value.file, `document ${index} file`),
    route: requireString(value.route, `document ${index} route`),
    metadata: parseMetadata(value.metadata, index),
  };

  if (value.sectionSummaries !== undefined) {
    if (!Array.isArray(value.sectionSummaries)) {
      throw new Error(`Invalid index: document ${index} sectionSummaries must be an array`);
    }
    document.sectionSummaries = value.sectionSummaries.map((item, section) =>
      parseSection(item, index, section),
    );
  }

  return document;
}

function parseMetadata(value: unknown, index: number): DocumentMetadata {
  if (!isRecord(value)) {
    throw new Error(`Invalid index: document ${index} metadata must be an object`);
  }

  const label = `document ${index} metadata`;
  return {
    title: requireString(value.title, `${label} title`),
    summary: requireString(value.summary, `${label} summary`),
    tags: requireStringArray(value.tags, `${label} tags`),
    topics: requireStringArray(value.topics, `${label} topics`),
    category: requireString(value.category, `${label} category`),
    entities: requireStringArray(value.entities, `${label} entities`),
    file: requireRelativeFile(value.file, `${label} file`),
    route: requireString(value.route, `${label} route`),
  };
}

function parseSection(value: unknown, doc: number, section: number): SectionSummary {
  if (!isRecord(value)) {
    throw new Error(`Invalid index: document ${doc} section ${section} must be an object`);
  }

  const label = `document ${doc} section ${section}`;
  return {
    headingPath: requireStringArray(value.headingPath, `${label} headingPath`),
    summary: requireString(value.summary, `${label} summary`),
    position: requirePosition(value.position, label),
  };
}

function parseChunk(
  value: unknown,
  index: number,
): SemanticChunk & { embedding?: number[] } {
  if (!isRecord(value)) {
    throw new Error(`Invalid index: chunk ${index} must be an object`);
  }

  const label = `chunk ${index}`;
  const chunk: SemanticChunk & { embedding?: number[] } = {
    id: requireString(value.id, `${label} id`),
    file: requireRelativeFile(value.file, `${label} file`),
    route: requireString(value.route, `${label} route`),
    headingPath: requireStringArray(value.headingPath, `${label} headingPath`),
    ...(value.text !== undefined ? { text: requireString(value.text, `${label} text`) } : {}),
    position: requirePosition(value.position, label),
  };

  if (value.embedding !== undefined) {
    chunk.embedding = requireEmbedding(value.embedding, `${label} embedding`);
  }

  return chunk;
}

function requireEmbedding(value: unknown, label: string): number[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== 'number' || !Number.isFinite(item))
  ) {
    throw new Error(`Invalid index: ${label} must be a non-empty array of numbers`);
  }
  return value;
}

function requirePosition(value: unknown, label: string): SourcePosition {
  if (
    !isRecord(value) ||
    typeof value.startLine !== 'number' ||
    typeof value.endLine !== 'number' ||
    !Number.isFinite(value.startLine) ||
    !Number.isFinite(value.endLine)
  ) {
    throw new Error(`Invalid index: ${label} must include numeric startLine and endLine`);
  }
  return { startLine: value.startLine, endLine: value.endLine };
}

function requireRelativeFile(value: unknown, label: string): string {
  const file = requireString(value, label);
  if (!isSafeRelativeFile(file)) {
    throw new Error(`Invalid index: ${label} must be a relative path`);
  }
  return file;
}

function isSafeRelativeFile(file: string): boolean {
  if (file.length === 0 || file.length > 1024) return false;
  if (file.startsWith('/') || file.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(file)) return false;
  if (file.includes('\\')) return false;

  const parts = file.split('/');
  return parts.every((part) => part.length > 0 && part !== '.' && part !== '..');
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid index: ${label} must be a string`);
  }
  return value;
}

function requireStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Invalid index: ${label} must be an array of strings`);
  }
  return value;
}

function optionalStringArray(
  value: unknown,
  index: number,
  label: string,
): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`Invalid eval case ${index}: ${label} must be an array of strings`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
