import fs from 'fs';
import path from 'path';
import { loadContentDir } from '../loader/content-loader';
import { FrontMatterParser } from '../core/frontmatter';
import { MarkdownParser } from '../core/parser';
import { FileRouter } from '../router/file-router';
import { DocumentRegistry } from '../content/registry';
import type { KnowledgeIndex, IndexedDocument, SemanticChunk } from './types';
import { chunkDocument, type ChunkOptions } from './chunk';
import { extractMetadata } from './metadata';
import { defaultConfig } from '../config/types';

export interface BuildIndexOptions {
  dir?: string;
  outDir?: string;
  chunkOptions?: ChunkOptions;
}

export async function buildIndex(options: BuildIndexOptions = {}): Promise<KnowledgeIndex> {
  const dir = options.dir ?? defaultConfig.contentDir;
  const outDir = options.outDir ?? '.manodx';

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
    indexedDocs.push({
      file: doc.file,
      route: doc.route,
      metadata,
    });

    const chunks = chunkDocument(doc, options.chunkOptions);
    for (const chunk of chunks) {
      allChunks.push({ ...chunk });
    }
  }

  const index: KnowledgeIndex = {
    version: 1,
    generatedAt: new Date().toISOString(),
    documents: indexedDocs,
    chunks: allChunks,
  };

  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const indexPath = path.join(outDir, 'index.json');
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));

  return index;
}

export async function loadIndex(indexPath: string): Promise<KnowledgeIndex> {
  const content = fs.readFileSync(indexPath, 'utf-8');
  return JSON.parse(content) as KnowledgeIndex;
}

export function getDefaultIndexPath(): string {
  return path.join('.manodx', 'index.json');
}

export function indexExists(indexPath?: string): boolean {
  const p = indexPath ?? getDefaultIndexPath();
  return fs.existsSync(p);
}
