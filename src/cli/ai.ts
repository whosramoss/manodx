import fs from 'fs';
import path from 'path';
import { buildIndex, loadIndex } from '../ai/index-builder';
import { summarize, createProvider } from '../ai/summarize';
import { exportIndex, type ExportFormat } from '../ai/export';
import { query } from '../ai/query';
import type { ManodxConfig } from '../config/types';
import { defaultConfig } from '../config/types';

export interface AiCommandOptions {
  root: string;
  config?: ManodxConfig;
}

export function showAiHelp(): void {
  console.log(`
manodx ai - AI knowledge pipeline

Commands:
  index [dir]              Build knowledge index from markdown
  summarize <file>         Generate document summary
  export --format <fmt>    Export index to different formats
  query <question>         Search and answer questions

Export formats:
  rag       JSONL with one chunk per line
  llms      llms.txt with site overview
  agent     JSON with document metadata
  markdown  Normalized markdown files
  summary   Extracted summaries

Examples:
  manodx ai index ./docs
  manodx ai summarize ./docs/architecture.md
  manodx ai export --format rag
  manodx ai query "How does authentication work?"
`);
}

function providerFrom(config: ManodxConfig) {
  if (!config.ai?.provider) return undefined;
  return createProvider(config.ai.provider, config.ai.model);
}

function indexFile(config: ManodxConfig): string {
  return path.join(config.ai?.outDir ?? '.manodx', 'index.json');
}

export async function runAiIndex(dir?: string, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const targetDir = dir ?? config.contentDir;

  console.log(`[manodx] Indexing ${targetDir}...`);

  const index = await buildIndex({ dir: targetDir, outDir: config.ai?.outDir ?? '.manodx' });
  
  console.log(`[manodx] Index complete!`);
  console.log(`  Documents: ${index.documents.length}`);
  console.log(`  Chunks: ${index.chunks.length}`);
  console.log(`  Output: ${indexFile(config)}`);
}

export async function runAiSummarize(file: string, options?: AiCommandOptions): Promise<void> {
  if (!fs.existsSync(file)) {
    console.error(`Error: File not found: ${file}`);
    process.exit(1);
  }
  
  const config = options?.config ?? defaultConfig;
  const provider = providerFrom(config);
  
  console.log(`[manodx] Summarizing ${file}...`);
  
  for await (const chunk of summarize(file, provider)) {
    process.stdout.write(chunk);
  }
  
  console.log('\n');
}

export async function runAiExport(format: ExportFormat, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const indexPath = indexFile(config);
  if (!fs.existsSync(indexPath)) {
    console.log('[manodx] Index not found, building...');
    await buildIndex({ dir: config.contentDir, outDir: config.ai?.outDir ?? '.manodx' });
  }

  const index = await loadIndex(indexPath);
  
  console.log(`[manodx] Exporting as ${format}...`);
  
  await exportIndex(index, format, {
    outDir: config.ai?.outDir ?? '.manodx',
    siteTitle: config.title,
    siteDescription: config.description,
  });
  
  console.log(`[manodx] Export complete!`);
}

export async function runAiQuery(question: string, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const indexPath = indexFile(config);
  if (!fs.existsSync(indexPath)) {
    console.log('[manodx] Index not found, building...');
    await buildIndex({ dir: config.contentDir, outDir: config.ai?.outDir ?? '.manodx' });
  }

  const index = await loadIndex(indexPath);
  const provider = providerFrom(config);
  
  console.log(`[manodx] Searching for: ${question}\n`);
  
  const result = await query(index, question, provider);
  
  if (result.answer) {
    console.log(result.answer);
    console.log('\nSources:');
  } else {
    console.log('Relevant chunks:');
  }
  
  for (const source of result.sources) {
    const headingStr = source.headingPath.join(' > ');
    console.log(`- ${source.file} · ${headingStr} · L${source.position.startLine}–L${source.position.endLine}`);
  }
}

export async function runAiCommand(args: string[], options: AiCommandOptions): Promise<void> {
  const subcommand = args[0];
  
  if (!subcommand || subcommand === 'help' || subcommand === '--help') {
    showAiHelp();
    return;
  }
  
  switch (subcommand) {
    case 'index': {
      const dir = args[1];
      await runAiIndex(dir, options);
      break;
    }
    
    case 'summarize': {
      const file = args[1];
      if (!file) {
        console.error('Error: File path is required');
        console.log('Usage: manodx ai summarize <file>');
        process.exit(1);
      }
      await runAiSummarize(file, options);
      break;
    }
    
    case 'export': {
      const formatIdx = args.indexOf('--format');
      const format = formatIdx !== -1 ? args[formatIdx + 1] : 'rag';
      if (!['rag', 'llms', 'agent', 'markdown', 'summary'].includes(format)) {
        console.error(`Error: Unknown format: ${format}`);
        console.log('Available formats: rag, llms, agent, markdown, summary');
        process.exit(1);
      }
      await runAiExport(format as ExportFormat, options);
      break;
    }
    
    case 'query': {
      const question = args.slice(1).join(' ');
      if (!question) {
        console.error('Error: Question is required');
        console.log('Usage: manodx ai query <question>');
        process.exit(1);
      }
      await runAiQuery(question, options);
      break;
    }
    
    default:
      console.error(`Unknown ai command: ${subcommand}`);
      showAiHelp();
      process.exit(1);
  }
}
