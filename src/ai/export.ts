import fs from 'fs';
import path from 'path';
import { resolveInside } from '../config/paths';
import type { KnowledgeIndex, SemanticChunk } from './types';
import { writeAtomic } from './write-atomic';

export type ExportFormat = 'rag' | 'llms' | 'agent' | 'markdown' | 'summary';

export interface ExportOptions {
  outDir?: string;
  siteTitle?: string;
  siteDescription?: string;
}

export async function exportIndex(
  index: KnowledgeIndex,
  format: ExportFormat,
  options: ExportOptions = {}
): Promise<string> {
  const outDir = options.outDir ?? '.manodx';

  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  
  switch (format) {
    case 'rag':
      return exportRag(index, outDir);
    case 'llms':
      return exportLlms(index, outDir, options);
    case 'agent':
      return exportAgent(index, outDir);
    case 'markdown':
      return exportMarkdown(index, outDir);
    case 'summary':
      return exportSummary(index, outDir);
    default:
      throw new Error(`Unknown export format: ${format}`);
  }
}

function exportRag(index: KnowledgeIndex, outDir: string): string {
  const outputPath = path.join(outDir, 'chunks.jsonl');
  
  const lines = index.chunks.map((chunk) => JSON.stringify(ragRecord(chunk)));
  
  writeAtomic(outputPath, lines.join('\n'));

  console.log(`  Output: ${outputPath}`);
  console.log(`  Chunks: ${index.chunks.length}`);
  
  const withEmbeddings = index.chunks.filter((c) => c.embedding && c.embedding.length > 0).length;
  if (withEmbeddings > 0) {
    console.log(`  With embeddings: ${withEmbeddings}`);
  }
  
  return outputPath;
}

function ragRecord(chunk: SemanticChunk & { embedding?: number[] }): Record<string, unknown> {
  if (typeof chunk.text !== 'string') {
    return {
      id: chunk.id,
      file: chunk.file,
      route: chunk.route,
      headingPath: chunk.headingPath,
      position: chunk.position,
      ...(chunk.embedding && chunk.embedding.length > 0 ? { embedding: chunk.embedding } : {}),
    };
  }

  return {
    id: chunk.id,
    file: chunk.file,
    route: chunk.route,
    heading: chunk.headingPath.join(' > '),
    text: chunk.text,
    lines: `${chunk.position.startLine}-${chunk.position.endLine}`,
    ...(chunk.embedding && chunk.embedding.length > 0 ? { embedding: chunk.embedding } : {}),
  };
}

function exportLlms(index: KnowledgeIndex, outDir: string, options: ExportOptions): string {
  const outputPath = path.join(outDir, 'llms.txt');
  
  const lines: string[] = [];

  lines.push(`# ${options.siteTitle ?? 'Site'}`);
  lines.push('');
  if (options.siteDescription) {
    lines.push(`> ${options.siteDescription}`);
    lines.push('');
  }
  
  lines.push('## Documents');
  lines.push('');
  
  for (const doc of index.documents) {
    const meta = doc.metadata;
    lines.push(`### ${meta.title}`);
    lines.push('');
    lines.push(`- Route: ${meta.route}`);
    lines.push(`- File: ${meta.file}`);
    if (meta.category) {
      lines.push(`- Category: ${meta.category}`);
    }
    if (meta.tags.length > 0) {
      lines.push(`- Tags: ${meta.tags.join(', ')}`);
    }
    if (meta.summary) {
      lines.push('');
      lines.push(meta.summary);
    }
    lines.push('');
  }
  
  lines.push('## Topics');
  lines.push('');
  
  const topicsByCategory = new Map<string, Set<string>>();
  for (const doc of index.documents) {
    const category = doc.metadata.category || 'General';
    if (!topicsByCategory.has(category)) {
      topicsByCategory.set(category, new Set());
    }
    for (const topic of doc.metadata.topics) {
      topicsByCategory.get(category)!.add(topic);
    }
  }
  
  for (const [category, topics] of topicsByCategory) {
    lines.push(`### ${category}`);
    for (const topic of topics) {
      lines.push(`- ${topic}`);
    }
    lines.push('');
  }
  
  writeAtomic(outputPath, lines.join('\n'));

  console.log(`  Output: ${outputPath}`);

  return outputPath;
}

function exportAgent(index: KnowledgeIndex, outDir: string): string {
  const outputPath = path.join(outDir, 'agent.json');
  
  const agentData = {
    version: index.version,
    generatedAt: index.generatedAt,
    documents: index.documents.map((doc) => ({
      route: doc.metadata.route,
      title: doc.metadata.title,
      summary: doc.metadata.summary,
      category: doc.metadata.category,
      tags: doc.metadata.tags,
      topics: doc.metadata.topics,
      entities: doc.metadata.entities,
    })),
  };
  
  writeAtomic(outputPath, JSON.stringify(agentData, null, 2));
  
  console.log(`  Output: ${outputPath}`);
  
  return outputPath;
}

function markdownOutput(markdownDir: string, file: string): string {
  const outputFile = file.replace(/\.md$/, '.normalized.md');
  return resolveInside(markdownDir, outputFile);
}

function exportMarkdown(index: KnowledgeIndex, outDir: string): string {
  const markdownDir = path.join(outDir, 'markdown');

  const chunksByFile = new Map<string, SemanticChunk[]>();
  for (const chunk of index.chunks) {
    if (!chunksByFile.has(chunk.file)) {
      chunksByFile.set(chunk.file, []);
    }
    chunksByFile.get(chunk.file)!.push(chunk);
  }

  const writes: Array<{ outputPath: string; content: string }> = [];

  for (const [file, chunks] of chunksByFile) {
    chunks.sort((a, b) => a.position.startLine - b.position.startLine);
    const content = chunks.map((chunk) => chunk.text ?? '').join('\n\n');
    writes.push({
      outputPath: markdownOutput(markdownDir, file),
      content,
    });
  }

  let fileCount = 0;
  for (const write of writes) {
    writeAtomic(write.outputPath, write.content);
    fileCount++;
  }
  
  console.log(`  Output: ${markdownDir}/`);
  console.log(`  Files: ${fileCount}`);
  
  return markdownDir;
}

function exportSummary(index: KnowledgeIndex, outDir: string): string {
  const outputPath = path.join(outDir, 'summaries.json');
  
  const summaries = index.documents.map((doc) => {
    const result: Record<string, unknown> = {
      route: doc.metadata.route,
      title: doc.metadata.title,
      summary: doc.metadata.summary,
    };

    if (doc.sectionSummaries && doc.sectionSummaries.length > 0) {
      result.sections = doc.sectionSummaries;
    }

    return result;
  });
  
  writeAtomic(outputPath, JSON.stringify(summaries, null, 2));
  
  console.log(`  Output: ${outputPath}`);
  
  const withSections = index.documents.filter((d) => d.sectionSummaries && d.sectionSummaries.length > 0).length;
  if (withSections > 0) {
    console.log(`  With sections: ${withSections}`);
  }
  
  return outputPath;
}
