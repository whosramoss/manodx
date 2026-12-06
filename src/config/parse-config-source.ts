import {
  isQuote,
  isSingleEquals,
  matchesWord,
  readIdentifier,
  readStringLiteral,
  skipString,
  skipWs,
  sliceBraces,
  stripComments,
  walkProperties,
} from './source-scan';

import type { AiConfig, ManodxConfig } from './types';
import { defaultConfig } from './types';

const PROVIDERS = ['openai', 'anthropic', 'gemini', 'ollama'] as const;
const TOP_LEVEL = new Set(['title', 'description', 'contentDir']);
const AI_KEYS = new Set(['provider', 'model', 'outDir', 'storeText']);

export interface ParsedProjectConfig {
  config: ManodxConfig;
  warnings: string[];
}

interface Fields {
  title?: string;
  description?: string;
  contentDir?: string;
  provider?: string;
  model?: string;
  outDir?: string;
  storeText?: boolean;
}

export function parseConfigSource(code: string): ParsedProjectConfig {
  const warnings: string[] = [];
  const stripped = stripComments(code);
  const objectSource = findExportedObject(stripped);

  if (!objectSource) {
    warnings.push(
      'manodx.config.ts could not be parsed; unread fields keep their defaults.',
    );
    return { config: { ...defaultConfig }, warnings };
  }

  const fields = collectFields(objectSource, warnings);
  const ai = aiFromFields(fields, warnings);

  return {
    config: {
      ...defaultConfig,
      title: fields.title ?? defaultConfig.title,
      description: fields.description ?? defaultConfig.description,
      contentDir: fields.contentDir ?? defaultConfig.contentDir,
      ...(ai ? { ai } : {}),
    },
    warnings,
  };
}

export function sanitizeAi(
  ai: AiConfig | undefined,
  warnings: string[],
): AiConfig | undefined {
  if (!ai || typeof ai !== 'object') return undefined;

  const next: AiConfig = {};

  if (ai.provider !== undefined) {
    if (
      typeof ai.provider === 'string' &&
      (PROVIDERS as readonly string[]).includes(ai.provider)
    ) {
      next.provider = ai.provider;
    } else {
      warnings.push(
        'ai.provider is not a supported provider; using the default.',
      );
    }
  }

  if (ai.model !== undefined) {
    if (typeof ai.model === 'string') next.model = ai.model;
    else warnings.push('ai.model is not a string; using the default.');
  }

  if (ai.outDir !== undefined) {
    if (typeof ai.outDir === 'string') next.outDir = ai.outDir;
    else warnings.push('ai.outDir is not a string; using the default.');
  }

  if (ai.storeText !== undefined) {
    if (typeof ai.storeText === 'boolean') next.storeText = ai.storeText;
    else warnings.push('ai.storeText is not a boolean; using the default.');
  }

  return Object.keys(next).length > 0 ? next : undefined;
}

function aiFromFields(fields: Fields, warnings: string[]): AiConfig | undefined {
  return sanitizeAi(
    {
      provider: fields.provider as AiConfig['provider'],
      model: fields.model,
      outDir: fields.outDir,
      storeText: fields.storeText,
    },
    warnings,
  );
}

function collectFields(source: string, warnings: string[]): Fields {
  const fields: Fields = {};

  walkProperties(source, (key, valueAt) => {
    if (key === 'ai') {
      readAiBlock(source, valueAt, fields, warnings);
      return;
    }
    if (!TOP_LEVEL.has(key)) return;
    assignLiteral(fields, key as Exclude<keyof Fields, 'storeText'>, source, valueAt, warnings, key);
  });

  return fields;
}

function readAiBlock(
  source: string,
  valueAt: number,
  fields: Fields,
  warnings: string[],
): void {
  const at = skipWs(source, valueAt);
  if (source[at] !== '{') {
    warnings.push(
      'ai is not an object literal; using defaults for provider, model, and outDir.',
    );
    fields.provider = undefined;
    fields.model = undefined;
    fields.outDir = undefined;
    fields.storeText = undefined;
    return;
  }

  const block = sliceBraces(source, at);
  walkProperties(block, (key, nestedAt) => {
    if (!AI_KEYS.has(key)) return;
    if (key === 'storeText') {
      const parsed = readBooleanLiteral(block, nestedAt);
      if (parsed === undefined) {
        fields.storeText = undefined;
        warnings.push('ai.storeText is not a boolean; using the default.');
        return;
      }
      fields.storeText = parsed;
      return;
    }
    assignLiteral(fields, key as Exclude<keyof Fields, 'storeText'>, block, nestedAt, warnings, `ai.${key}`);
  });
}

function readBooleanLiteral(source: string, valueAt: number): boolean | undefined {
  if (matchesWord(source, valueAt, 'true')) return true;
  if (matchesWord(source, valueAt, 'false')) return false;
  return undefined;
}

function assignLiteral(
  fields: Fields,
  key: Exclude<keyof Fields, 'storeText'>,
  source: string,
  valueAt: number,
  warnings: string[],
  label: string,
): void {
  const literal = readStringLiteral(source, valueAt);
  if (literal === undefined) {
    delete fields[key];
    warnings.push(`${label} is not a string literal; using the default.`);
    return;
  }
  fields[key] = literal;
}

function findExportedObject(code: string): string | null {
  const valueAt = findExportDefault(code);
  if (valueAt < 0) return null;

  if (code[valueAt] === '{') return sliceBraces(code, valueAt);

  const name = readIdentifier(code, valueAt);
  if (!name) return null;
  return findAssignedObject(code, name.name, valueAt);
}

function findAssignedObject(
  code: string,
  name: string,
  before: number,
): string | null {
  let searchFrom = 0;
  let found: string | null = null;

  while (searchFrom < before) {
    const declared = findDeclaration(code, name, searchFrom, before);
    if (declared < 0) break;

    const eq = skipToAssign(code, declared);
    if (eq >= 0 && eq < before) {
      const valueAt = skipWs(code, eq + 1);
      if (code[valueAt] === '{') found = sliceBraces(code, valueAt);
    }

    searchFrom = declared + 1;
  }

  return found;
}

function findExportDefault(code: string): number {
  let i = 0;
  while (i < code.length) {
    if (isQuote(code[i])) {
      i = skipString(code, i);
      continue;
    }
    if (matchesWord(code, i, 'export')) {
      const afterExport = skipWs(code, i + 'export'.length);
      if (matchesWord(code, afterExport, 'default')) {
        return skipWs(code, afterExport + 'default'.length);
      }
    }
    i++;
  }
  return -1;
}

function findDeclaration(
  code: string,
  name: string,
  from: number,
  before: number,
): number {
  let i = from;
  while (i < before) {
    if (isQuote(code[i])) {
      i = skipString(code, i);
      continue;
    }
    for (const keyword of ['const', 'let', 'var'] as const) {
      if (!matchesWord(code, i, keyword)) continue;
      const identAt = skipWs(code, i + keyword.length);
      const ident = readIdentifier(code, identAt);
      if (ident && ident.name === name) return ident.end;
    }
    i++;
  }
  return -1;
}

function skipToAssign(code: string, i: number): number {
  i = skipWs(code, i);
  if (code[i] !== ':') {
    return isSingleEquals(code, i) ? i : -1;
  }

  let angle = 0;
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  i++;

  while (i < code.length) {
    if (isQuote(code[i])) {
      i = skipString(code, i);
      continue;
    }
    if (code[i] === '<') angle++;
    else if (code[i] === '>') angle = Math.max(0, angle - 1);
    else if (code[i] === '{') brace++;
    else if (code[i] === '}') brace = Math.max(0, brace - 1);
    else if (code[i] === '(') paren++;
    else if (code[i] === ')') paren = Math.max(0, paren - 1);
    else if (code[i] === '[') bracket++;
    else if (code[i] === ']') bracket = Math.max(0, bracket - 1);
    else if (
      isSingleEquals(code, i) &&
      angle === 0 &&
      brace === 0 &&
      paren === 0 &&
      bracket === 0
    ) {
      return i;
    }
    i++;
  }

  return -1;
}
