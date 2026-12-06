import fs from 'fs';
import path from 'path';
import { buildIndex, loadIndex } from '../ai/index-builder';
import { summarize, summarizeSections, createProvider } from '../ai/summarize';
import { exportIndex, type ExportFormat } from '../ai/export';
import { query } from '../ai/query';
import { evaluate } from '../ai/evaluate';
import { parseEvalCases } from '../ai/schema';
import { writeAtomic } from '../ai/write-atomic';
import type { ManodxConfig } from '../config/types';
import { defaultConfig } from '../config/types';
import { assertKnowledgeOutDir, resolveInside } from '../config/paths';
import { logProvider } from '../ai/provider-info';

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
  eval <file.json>         Evaluate retrieval against a golden set

Export formats:
  rag       JSONL with one chunk per line
  llms      llms.txt with site overview
  agent     JSON with document metadata
  markdown  Normalized markdown files
  summary   Extracted summaries

Options:
  --sections               Summarize each section (for summarize command)

Examples:
  manodx ai index ./docs
  manodx ai summarize ./docs/architecture.md
  manodx ai summarize ./docs/architecture.md --sections
  manodx ai export --format rag
  manodx ai query "How does authentication work?"
  manodx ai eval ./eval.json
`);
}

function providerFrom(config: ManodxConfig) {
  if (!config.ai?.provider) return undefined;
  const provider = createProvider(config.ai.provider, config.ai.model);
  logProvider(config.ai.provider, config.ai.model);
  return provider;
}

function locations(config: ManodxConfig, options?: AiCommandOptions, dir?: string) {
  const root = options?.root ?? process.cwd();
  const contentDir = resolveInside(root, dir ?? config.contentDir);
  const outDir = assertKnowledgeOutDir(root, config.ai?.outDir ?? '.manodx', contentDir);
  return {
    root,
    contentDir,
    outDir,
    indexPath: path.join(outDir, 'index.json'),
  };
}

export async function runAiIndex(dir?: string, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const { root, contentDir, outDir, indexPath } = locations(config, options, dir);
  const provider = providerFrom(config);

  console.log(`[manodx] Indexing ${contentDir}...`);

  const index = await buildIndex({
    root,
    dir: contentDir,
    outDir,
    provider,
    storeText: config.ai?.storeText,
  });
  
  console.log(`[manodx] Index complete!`);
  console.log(`  Documents: ${index.documents.length}`);
  console.log(`  Chunks: ${index.chunks.length}`);

  const withEmbeddings = index.chunks.filter((c) => c.embedding && c.embedding.length > 0).length;
  if (withEmbeddings > 0) {
    console.log(`  With embeddings: ${withEmbeddings}`);
  }

  console.log(`  Output: ${indexPath}`);
}

export async function runAiSummarize(
  file: string,
  options?: AiCommandOptions,
  sections?: boolean
): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const root = options?.root ?? process.cwd();
  const target = resolveInside(root, file);

  if (!fs.existsSync(target)) {
    console.error(`Error: File not found: ${file}`);
    process.exit(1);
  }

  const provider = providerFrom(config);
  
  if (sections) {
    console.log(`[manodx] Summarizing sections of ${target}...`);

    const sectionSummaries = await summarizeSections(target, provider);
    
    for (const section of sectionSummaries) {
      const heading = section.headingPath.join(' > ');
      console.log(`\n## ${heading}`);
      console.log(`L${section.position.startLine}–L${section.position.endLine}`);
      console.log(section.summary);
    }
    
    console.log('');
  } else {
    console.log(`[manodx] Summarizing ${target}...`);

    for await (const chunk of summarize(target, provider)) {
      process.stdout.write(chunk);
    }
    
    console.log('\n');
  }
}

export async function runAiExport(format: ExportFormat, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const { root, contentDir, outDir, indexPath } = locations(config, options);
  if (!fs.existsSync(indexPath)) {
    console.log('[manodx] Index not found, building...');
    await buildIndex({ root, dir: contentDir, outDir, storeText: config.ai?.storeText });
  }

  const index = await loadIndex(indexPath);

  console.log(`[manodx] Exporting as ${format}...`);

  await exportIndex(index, format, {
    outDir,
    siteTitle: config.title,
    siteDescription: config.description,
  });
  
  console.log(`[manodx] Export complete!`);
}

export async function runAiQuery(question: string, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const { root, contentDir, outDir, indexPath } = locations(config, options);
  const provider = providerFrom(config);

  if (!fs.existsSync(indexPath)) {
    console.log('[manodx] Index not found, building...');
    await buildIndex({
      root,
      dir: contentDir,
      outDir,
      provider,
      storeText: config.ai?.storeText,
    });
  }

  const index = await loadIndex(indexPath);
  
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

export async function runAiEval(evalFile: string, options?: AiCommandOptions): Promise<void> {
  const config = options?.config ?? defaultConfig;
  const root = options?.root ?? process.cwd();
  const target = resolveInside(root, evalFile);
  const { indexPath, outDir } = locations(config, options);

  if (!fs.existsSync(target)) {
    console.error(`Error: File not found: ${evalFile}`);
    process.exit(1);
  }

  if (!fs.existsSync(indexPath)) {
    console.error(`Error: Index not found at ${indexPath}`);
    console.log('Run "manodx ai index" first to build the index.');
    process.exit(1);
  }

  const index = await loadIndex(indexPath);

  let cases;
  try {
    cases = parseEvalCases(JSON.parse(fs.readFileSync(target, 'utf-8')));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to parse ${target}`);
    console.error(message);
    process.exit(1);
  }

  const provider = providerFrom(config);

  console.log(`[manodx] Evaluating ${cases.length} cases...`);

  const report = await evaluate(index, cases, provider);

  console.log(`\nResults:`);
  console.log(`  Cases: ${report.cases}`);
  console.log(`  Hits: ${report.hits}`);
  console.log(`  Hit Rate: ${(report.hitRate * 100).toFixed(1)}%`);
  console.log(`  MRR: ${report.mrr.toFixed(3)}`);

  const outputPath = path.join(outDir, 'eval.json');
  writeAtomic(outputPath, JSON.stringify(report, null, 2));
  console.log(`\n  Output: ${outputPath}`);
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
      const sectionsFlag = args.includes('--sections');
      const file = args.find((a) => a !== 'summarize' && a !== '--sections');
      if (!file) {
        console.error('Error: File path is required');
        console.log('Usage: manodx ai summarize <file> [--sections]');
        process.exit(1);
      }
      await runAiSummarize(file, options, sectionsFlag);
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

    case 'eval': {
      const evalFile = args[1];
      if (!evalFile) {
        console.error('Error: Eval file is required');
        console.log('Usage: manodx ai eval <file.json>');
        process.exit(1);
      }
      await runAiEval(evalFile, options);
      break;
    }
    
    default:
      console.error(`Unknown ai command: ${subcommand}`);
      showAiHelp();
      process.exit(1);
  }
}
