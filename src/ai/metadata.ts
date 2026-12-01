import type { Document } from '../content/document';
import type { BlockNode, InlineNode } from '../core/ast';
import type { DocumentMetadata } from './types';

export function extractMetadata(document: Document): DocumentMetadata {
  return {
    title: document.title,
    summary: extractSummary(document),
    tags: extractTags(document),
    topics: extractTopics(document),
    category: extractCategory(document),
    entities: extractEntities(document),
    file: document.file,
    route: document.route,
  };
}

function extractSummary(document: Document): string {
  for (const node of document.ast.children) {
    if (node.type === 'paragraph') {
      return renderInlineToText(node.children);
    }
  }
  return document.meta.description ?? '';
}

function extractTags(document: Document): string[] {
  const tagsStr = document.meta.tags ?? '';
  if (!tagsStr.trim()) return [];

  return tagsStr
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

function extractTopics(document: Document): string[] {
  const topics: string[] = [];

  const walk = (nodes: BlockNode[]) => {
    for (const node of nodes) {
      if (node.type === 'heading') {
        topics.push(renderInlineToText(node.children));
      }
      if (node.type === 'blockquote') {
        walk(node.children);
      }
      if (node.type === 'component') {
        walk(node.children);
      }
    }
  };

  walk(document.ast.children);
  return topics;
}

function extractCategory(document: Document): string {
  if (document.meta.category) {
    return document.meta.category;
  }

  const parts = document.route.split('/').filter(Boolean);
  if (parts.length > 1) {
    return parts[0];
  }

  const fileParts = document.file.split('/');
  if (fileParts.length > 1) {
    return fileParts[0];
  }

  return '';
}

function extractEntities(document: Document): string[] {
  const entities = new Set<string>();

  const walkInline = (nodes: InlineNode[]) => {
    for (const node of nodes) {
      if (node.type === 'code') {
        const value = node.value.trim();
        if (value && !value.includes(' ') && value.length < 50) {
          entities.add(value);
        }
      }
      if (node.type === 'link') {
        const text = renderInlineToText(node.children);
        if (text && !text.includes(' ') && text.length < 50) {
          entities.add(text);
        }
        walkInline(node.children);
      }
      if (node.type === 'strong' || node.type === 'emphasis') {
        walkInline(node.children);
      }
    }
  };

  const walkBlock = (nodes: BlockNode[]) => {
    for (const node of nodes) {
      if (node.type === 'paragraph' || node.type === 'heading') {
        walkInline(node.children);
      }
      if (node.type === 'component') {
        entities.add(node.name);
        walkBlock(node.children);
      }
      if (node.type === 'blockquote') {
        walkBlock(node.children);
      }
      if (node.type === 'list') {
        for (const item of node.items) {
          walkBlock(item.children);
        }
      }
    }
  };

  walkBlock(document.ast.children);

  return Array.from(entities);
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
