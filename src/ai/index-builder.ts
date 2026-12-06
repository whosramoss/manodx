import fs from 'fs';
import path from 'path';
import { loadContentDir } from '../loader/content-loader';
import { FrontMatterParser } from '../core/frontmatter';
import { MarkdownParser } from '../core/parser';
import { FileRouter } from '../router/file-router';
import { DocumentRegistry } from '../content/registry';
import type { KnowledgeIndex, IndexedDocument, SemanticChunk, SectionSummary } from './types';
import { chunkDocument, type ChunkOptions } from './chunk';
import { extractMetadata } from './metadata';
import { defaultConfig } from '../config/types';
import { assertKnowledgeOutDir, resolveInside } from '../config/paths';
import type { KnowledgeProvider } from './provider';
import { parseKnowledgeIndex } from './schema';
import { writeAtomic } from './write-atomic';
import { MAX_BATCH_CHARS, MAX_CHUNKS } from './limits';

export interface BuildIndexOptions {
  root?: string;
  dir?: string;
  outDir?: string;
  chunkOptions?: ChunkOptions;
  provider?: KnowledgeProvider;
  storeText?: boolean;
}

const EMBED_BATCH_SIZE = 64;

function embeddingBatches<T extends { text?: string }>(chunks: T[]): T[][] {
  const batches: T[][] = [];
  let batch: T[] = [];
  let chars = 0;

  const flush = () => {
    if (batch.length === 0) return;
    batches.push(batch);
    batch = [];
    chars = 0;
  };

  for (const chunk of chunks) {
    const length = chunk.text?.length ?? 0;
    if (length > MAX_BATCH_CHARS) {
      throw new Error(`Embedding batch exceeds ${MAX_BATCH_CHARS} characters`);
    }
    if (batch.length === EMBED_BATCH_SIZE || chars + length > MAX_BATCH_CHARS) {
      flush();
    }
    batch.push(chunk);
    chars += length;
  }

  flush();
  return batches;
}

async function computeEmbeddings(
  chunks: Array<SemanticChunk & { embedding?: number[] }>,
  provider: KnowledgeProvider
): Promise<void> {
  if (!provider.embed) {
    console.log(`[manodx] Provider ${provider.id} does not support embeddings`);
    return;
  }

  const batches = embeddingBatches(chunks);
  console.log(`[manodx] Computing embeddings for ${chunks.length} chunks...`);
  let embedded = 0;

  for (const batch of batches) {
    const texts = batch.map((chunk) => chunk.text ?? '');
    const embeddings = await provider.embed(texts);

    if (embeddings.length !== batch.length) {
      throw new Error(
        `Embedding count mismatch: expected ${batch.length}, got ${embeddings.length}`
      );
    }

    for (let j = 0; j < batch.length; j++) {
      batch[j].embedding = embeddings[j];
    }

    embedded += batch.length;
    console.log(`[manodx] Embedded ${embedded}/${chunks.length} chunks`);
  }
}

function extractSectionSummaries(
  chunks: SemanticChunk[],
  file: string
): SectionSummary[] {
  const fileChunks = chunks
    .filter((c) => c.file === file)
    .sort((a, b) => a.position.startLine - b.position.startLine);

  const sectionMap = new Map<string, SemanticChunk[]>();

  for (const chunk of fileChunks) {
    const key = chunk.headingPath.join(' > ');
    if (!sectionMap.has(key)) {
      sectionMap.set(key, []);
    }
    sectionMap.get(key)!.push(chunk);
  }

  const summaries: SectionSummary[] = [];

  for (const [, sectionChunks] of sectionMap) {
    if (sectionChunks.length === 0) continue;

    const first = sectionChunks[0];
    const last = sectionChunks[sectionChunks.length - 1];
    const text = sectionChunks.map((chunk) => chunk.text ?? '').join('\n\n');
    const summary = extractFirstParagraph(text);

    summaries.push({
      headingPath: first.headingPath,
      summary,
      position: {
        startLine: first.position.startLine,
        endLine: last.position.endLine,
      },
    });
  }

  return summaries;
}

function extractFirstParagraph(text: string): string {
  const lines = text.split('\n');
  const paragraphLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) continue;
    if (trimmed.startsWith('```')) break;
    if (trimmed === '' && paragraphLines.length > 0) break;
    if (trimmed) paragraphLines.push(trimmed);
  }

  return paragraphLines.join(' ') || 'No summary available.';
}

export async function buildIndex(options: BuildIndexOptions = {}): Promise<KnowledgeIndex> {
  const root = options.root ?? process.cwd();
  const dir = resolveInside(root, options.dir ?? defaultConfig.contentDir);
  const outDir = assertKnowledgeOutDir(root, options.outDir ?? '.manodx', dir);

  const rawContent = loadContentDir(dir);

  const frontMatter = new FrontMatterParser();
  const parser = new MarkdownParser();
  const router = new FileRouter(defaultConfig.contentMarker, defaultConfig.indexFile);
  const registry = new DocumentRegistry(frontMatter, parser, router);

  const modules: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawContent)) {
    modules[`${defaultConfig.contentMarker}${key}`] = value;
  }

  registry.load(modules);

  const documents = registry.all();
  const indexedDocs: IndexedDocument[] = [];
  const allChunks: Array<SemanticChunk & { embedding?: number[] }> = [];

  for (const doc of documents) {
    const metadata = extractMetadata(doc);
    const chunks = chunkDocument(doc, options.chunkOptions);

    for (const chunk of chunks) {
      allChunks.push({ ...chunk });
    }

    const sectionSummaries = extractSectionSummaries(chunks, doc.file);

    indexedDocs.push({
      file: doc.file,
      route: doc.route,
      metadata,
      sectionSummaries,
    });
  }

  if (allChunks.length > MAX_CHUNKS) {
    throw new Error(`Index exceeds ${MAX_CHUNKS} chunks`);
  }

  if (options.provider) {
    await computeEmbeddings(allChunks, options.provider);
  }

  const index: KnowledgeIndex = {
    version: 1,
    generatedAt: new Date().toISOString(),
    documents: indexedDocs,
    chunks: options.storeText === false ? allChunks.map(chunkWithoutText) : allChunks,
  };

  const indexPath = path.join(outDir, 'index.json');
  writeAtomic(indexPath, JSON.stringify(index, null, 2));

  return index;
}

function chunkWithoutText<T extends { text?: string }>(chunk: T): Omit<T, 'text'> {
  const stored = { ...chunk };
  delete stored.text;
  return stored;
}

const MAX_INDEX_BYTES = 32 * 1024 * 1024;

export async function loadIndex(indexPath: string): Promise<KnowledgeIndex> {
  const stat = fs.statSync(indexPath);
  if (!stat.isFile()) {
    throw new Error(`Index is not a file: ${indexPath}`);
  }
  if (stat.size > MAX_INDEX_BYTES) {
    throw new Error(`Index exceeds 32 MB: ${indexPath}`);
  }

  const content = fs.readFileSync(indexPath, 'utf-8');
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new Error(`Invalid index JSON: ${indexPath}`);
  }
  return parseKnowledgeIndex(value);
}

export function getDefaultIndexPath(): string {
  return path.join('.manodx', 'index.json');
}

export function indexExists(indexPath?: string): boolean {
  const p = indexPath ?? getDefaultIndexPath();
  return fs.existsSync(p);
}
