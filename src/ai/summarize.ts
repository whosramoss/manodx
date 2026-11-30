import fs from 'fs';
import { FrontMatterParser } from '../core/frontmatter';
import type { InlineNode } from '../core/ast';
import { MarkdownParser } from '../core/parser';
import { normalizeMarkdown } from './normalize';
import type { KnowledgeProvider, ProviderId } from './provider';
import { OpenAIProvider, AnthropicProvider, GeminiProvider, OllamaProvider } from './provider';

export function createProvider(id: ProviderId, model?: string): KnowledgeProvider {
  switch (id) {
    case 'openai':
      return new OpenAIProvider(model);
    case 'anthropic':
      return new AnthropicProvider(model);
    case 'gemini':
      return new GeminiProvider(model);
    case 'ollama':
      return new OllamaProvider(model);
    default:
      throw new Error(`Unknown provider: ${id}`);
  }
}

const SUMMARIZE_PROMPT = `You are a technical documentation assistant. Summarize the following markdown document in 2-3 paragraphs. Focus on:
1. The main purpose and functionality described
2. Key concepts and features
3. Important technical details

Be concise but comprehensive. Write in the same language as the document.

Document:
`;

export async function* summarize(
  filePath: string,
  provider?: KnowledgeProvider
): AsyncIterable<string> {
  const content = fs.readFileSync(filePath, 'utf-8');

  const frontMatter = new FrontMatterParser();
  const { content: markdown } = frontMatter.parse(content);
  const normalized = normalizeMarkdown(markdown);

  if (!provider) {
    yield extractLocalSummary(markdown);
    return;
  }

  const prompt = SUMMARIZE_PROMPT + normalized;
  
  for await (const token of provider.complete(prompt)) {
    yield token;
  }
}

export async function* summarizeMany(
  filePaths: string[],
  provider?: KnowledgeProvider
): AsyncIterable<{ file: string; summary: string }> {
  for (const filePath of filePaths) {
    let summary = '';
    
    for await (const token of summarize(filePath, provider)) {
      summary += token;
    }
    
    yield { file: filePath, summary };
  }
}

function extractLocalSummary(markdown: string): string {
  const parser = new MarkdownParser();
  const ast = parser.parse(markdown);

  for (const node of ast.children) {
    if (node.type === 'paragraph') {
      const text = renderInlineToText(node.children).trim();
      if (text) return text;
    }
  }

  return 'No summary available.';
}

function renderInlineToText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.value;
      if (node.type === 'code') return node.value;
      if ('children' in node) return renderInlineToText(node.children);
      if (node.type === 'image') return node.alt;
      return '';
    })
    .join('');
}
