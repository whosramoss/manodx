import { MarkdownParser } from '../core/parser';
import type { BlockNode, InlineNode, Root, ListItem } from '../core/ast';

export function normalizeMarkdown(raw: string): string {
  const parser = new MarkdownParser();
  const ast = parser.parse(raw);
  return renderNormalized(ast);
}

function renderNormalized(root: Root): string {
  return root.children.map(renderBlock).join('\n\n');
}

function renderBlock(node: BlockNode): string {
  switch (node.type) {
    case 'heading':
      return `${'#'.repeat(node.depth)} ${renderInlineNodes(node.children)}`;

    case 'paragraph':
      return renderInlineNodes(node.children);

    case 'list':
      return renderList(node.ordered, node.start, node.items);

    case 'table':
      return renderTable(node);

    case 'code':
      const lang = node.lang ?? '';
      return `\`\`\`${lang}\n${node.value}\n\`\`\``;

    case 'blockquote':
      return node.children
        .map(renderBlock)
        .map((line) => `> ${line}`)
        .join('\n');

    case 'thematicBreak':
      return '---';

    case 'component':
      return renderComponent(node);

    default:
      return '';
  }
}

function renderList(ordered: boolean, start: number, items: ListItem[]): string {
  return items
    .map((item, i) => {
      const marker = ordered ? `${start + i}.` : '-';
      const content = item.children.map(renderBlock).join('\n');
      const lines = content.split('\n');
      const first = `${marker} ${lines[0]}`;
      const rest = lines.slice(1).map((l) => `   ${l}`);
      return [first, ...rest].join('\n');
    })
    .join('\n');
}

function renderTable(node: { align: (string | null)[]; header: InlineNode[][]; rows: InlineNode[][][] }): string {
  const headerRow = `| ${node.header.map(renderInlineNodes).join(' | ')} |`;

  const separator = `| ${node.align
    .map((a) => {
      if (a === 'left') return ':---';
      if (a === 'center') return ':---:';
      if (a === 'right') return '---:';
      return '---';
    })
    .join(' | ')} |`;

  const bodyRows = node.rows
    .map((row) => `| ${row.map(renderInlineNodes).join(' | ')} |`)
    .join('\n');

  return [headerRow, separator, bodyRows].filter(Boolean).join('\n');
}

function renderComponent(node: { name: string; props: Record<string, string>; children: BlockNode[] }): string {
  const propsStr = Object.entries(node.props)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');

  const opening = propsStr ? `[${node.name} ${propsStr}]` : `[${node.name}]`;

  if (node.children.length === 0) {
    return opening;
  }

  const content = node.children.map(renderBlock).join('\n\n');
  return `${opening}\n${content}\n[/${node.name}]`;
}

function renderInlineNodes(nodes: InlineNode[]): string {
  return nodes.map(renderInline).join('');
}

function renderInline(node: InlineNode): string {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'strong':
      return `**${renderInlineNodes(node.children)}**`;
    case 'emphasis':
      return `*${renderInlineNodes(node.children)}*`;
    case 'code':
      return `\`${node.value}\``;
    case 'link':
      return `[${renderInlineNodes(node.children)}](${node.url})`;
    case 'image':
      return `![${node.alt}](${node.url})`;
    default:
      return '';
  }
}
