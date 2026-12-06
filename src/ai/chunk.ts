import type { Document } from '../content/document';
import type { BlockNode } from '../core/ast';
import type { SemanticChunk, SourcePosition } from './types';

export interface ChunkOptions {
  maxChars?: number;
}

export function chunkDocument(
  document: Document,
  options: ChunkOptions = {}
): SemanticChunk[] {
  const { maxChars = 2000 } = options;
  const chunks: SemanticChunk[] = [];
  const headingPath: string[] = [];

  let currentText = '';
  let currentStartLine = 1;
  let currentEndLine = 1;

  const flushChunk = () => {
    if (currentText.trim()) {
      chunks.push({
        id: generateChunkId(document.file, headingPath, chunks.length),
        file: document.file,
        route: document.route,
        headingPath: [...headingPath],
        text: currentText.trim(),
        position: {
          startLine: currentStartLine,
          endLine: currentEndLine,
        },
      });
    }
    currentText = '';
  };

  const processBlock = (node: BlockNode & { position?: SourcePosition }) => {
    const pos = node.position ?? { startLine: currentEndLine, endLine: currentEndLine };

    if (node.type === 'heading') {
      flushChunk();

      while (headingPath.length >= node.depth) {
        headingPath.pop();
      }
      headingPath.push(getHeadingText(node));

      currentStartLine = pos.startLine;
      currentEndLine = pos.endLine;
      currentText = renderBlockForChunk(node);
      return;
    }

    const blockText = renderBlockForChunk(node);

    if (currentText && (currentText.length + blockText.length > maxChars)) {
      if (blockText.length <= maxChars) {
        flushChunk();
        currentStartLine = pos.startLine;
      }
    }

    if (!currentText) {
      currentStartLine = pos.startLine;
    }

    currentText += (currentText ? '\n\n' : '') + blockText;
    currentEndLine = pos.endLine;
  };

  for (const node of document.ast.children) {
    processBlock(node as BlockNode & { position?: SourcePosition });
  }

  flushChunk();

  return chunks;
}

function generateChunkId(file: string, headingPath: string[], index: number): string {
  const pathSlug = headingPath
    .map((h) => h.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))
    .join('-');

  const base = file.replace(/\.md$/, '');
  return pathSlug ? `${base}#${pathSlug}` : `${base}#chunk-${index}`;
}

function getHeadingText(node: BlockNode): string {
  if (node.type !== 'heading') return '';
  return node.children
    .map((child) => {
      if (child.type === 'text') return child.value;
      if ('children' in child) return child.children.map((c) => ('value' in c ? c.value : '')).join('');
      return '';
    })
    .join('');
}

function renderBlockForChunk(node: BlockNode): string {
  switch (node.type) {
    case 'heading':
      return `${'#'.repeat(node.depth)} ${getHeadingText(node)}`;

    case 'paragraph':
      return node.children
        .map((child) => {
          if (child.type === 'text') return child.value;
          if (child.type === 'code') return `\`${child.value}\``;
          if (child.type === 'strong') return `**${renderInlineChildren(child.children)}**`;
          if (child.type === 'emphasis') return `*${renderInlineChildren(child.children)}*`;
          if (child.type === 'link') return `[${renderInlineChildren(child.children)}](${child.url})`;
          if (child.type === 'image') return `![${child.alt}](${child.url})`;
          return '';
        })
        .join('');

    case 'code':
      return `\`\`\`${node.lang ?? ''}\n${node.value}\n\`\`\``;

    case 'list':
      return node.items
        .map((item, i) => {
          const marker = node.ordered ? `${node.start + i}.` : '-';
          const content = item.children.map(renderBlockForChunk).join('\n');
          return `${marker} ${content}`;
        })
        .join('\n');

    case 'table':
      const header = `| ${node.header.map(renderInlineChildren).join(' | ')} |`;
      const sep = `| ${node.align.map((a) => (a === 'center' ? ':---:' : a === 'right' ? '---:' : '---')).join(' | ')} |`;
      const rows = node.rows.map((r) => `| ${r.map(renderInlineChildren).join(' | ')} |`).join('\n');
      return [header, sep, rows].join('\n');

    case 'blockquote':
      return node.children.map(renderBlockForChunk).map((l) => `> ${l}`).join('\n');

    case 'thematicBreak':
      return '---';

    case 'component':
      const props = Object.entries(node.props).map(([k, v]) => `${k}="${v}"`).join(' ');
      const opening = props ? `[${node.name} ${props}]` : `[${node.name}]`;
      if (node.children.length === 0) return opening;
      const content = node.children.map(renderBlockForChunk).join('\n\n');
      return `${opening}\n${content}\n[/${node.name}]`;

    default:
      return '';
  }
}

function renderInlineChildren(nodes: Array<{ type: string; value?: string; children?: any[] }>): string {
  return nodes
    .map((n) => {
      if (n.type === 'text' && n.value) return n.value;
      if (n.children) return renderInlineChildren(n.children);
      return '';
    })
    .join('');
}
