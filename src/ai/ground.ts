import type { SemanticChunk } from './types';

export const CONTEXT_START = '<<<MANODX_CONTEXT>>>';
export const CONTEXT_END = '<<<END_MANODX_CONTEXT>>>';

const BROKEN_CONTEXT_END = '<<<END_MANODX_CONTEXT >>>';
const LEADING_WRAPPER = /^[`"'“”‘’(\[{<]+/;
const TRAILING_WRAPPER = /[`"'“”‘’)\]}>,;:!?]+$/;
const SOURCE_EXTENSION = /\.(?:mdx|md|json|txt|ts|js)(?=$|[^A-Za-z0-9])/i;
const REPLACEMENT = '[fonte fora do índice]';

export function breakClosingSentinel(text: string): string {
  return text.replaceAll(CONTEXT_END, BROKEN_CONTEXT_END);
}

export function untrustedBlock(data: string): string {
  return [CONTEXT_START, breakClosingSentinel(data), CONTEXT_END].join('\n\n');
}

export function groundAnswer(answer: string, sources: SemanticChunk[]): string {
  const allowed = new Set<string>();
  for (const source of sources) {
    allowed.add(source.id);
    allowed.add(source.file);
    allowed.add(source.route);
  }

  return answer.replace(/\S+/g, (token) => {
    const value = unwrapToken(token);
    if (!value || !looksLikeSource(value) || allowed.has(value)) {
      return token;
    }
    return REPLACEMENT;
  });
}

function looksLikeSource(value: string): boolean {
  return value.includes('/') || SOURCE_EXTENSION.test(value);
}

function unwrapToken(token: string): string {
  let value = token;
  while (value.length > 0) {
    const next = value.replace(LEADING_WRAPPER, '').replace(TRAILING_WRAPPER, '');
    if (next === value) return value;
    value = next;
  }
  return value;
}
