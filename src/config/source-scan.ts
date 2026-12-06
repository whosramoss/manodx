export function walkProperties(
  source: string,
  onProp: (key: string, valueAt: number) => void,
): void {
  let i = skipWs(source, 1);

  while (i < source.length) {
    if (source[i] === '}') return;
    if (source[i] === ',') {
      i = skipWs(source, i + 1);
      continue;
    }
    if (source.startsWith('...', i)) {
      i = skipValue(source, i + 3);
      continue;
    }

    const key = readKey(source, i);
    if (!key) {
      i = skipValue(source, i);
      continue;
    }

    i = skipWs(source, key.end);
    if (source[i] !== ':') {
      onProp(key.name, i);
      i = skipValue(source, i);
      continue;
    }

    const valueAt = skipWs(source, i + 1);
    onProp(key.name, valueAt);
    i = skipValue(source, valueAt);
  }
}

function readKey(
  source: string,
  i: number,
): { name: string; end: number } | null {
  i = skipWs(source, i);
  if (isQuote(source[i]) && source[i] !== '`') {
    const literal = readStringLiteral(source, i);
    if (literal === undefined) return null;
    return { name: literal, end: skipString(source, i) };
  }
  return readIdentifier(source, i);
}

export function readIdentifier(
  source: string,
  i: number,
): { name: string; end: number } | null {
  if (!/[A-Za-z_$]/.test(source[i] ?? '')) return null;
  let j = i + 1;
  while (j < source.length && /[A-Za-z0-9_$]/.test(source[j])) j++;
  return { name: source.slice(i, j), end: j };
}

export function readStringLiteral(source: string, i: number): string | undefined {
  i = skipWs(source, i);
  const quote = source[i];
  if (quote !== '"' && quote !== "'") return undefined;

  let value = '';
  i++;
  while (i < source.length) {
    if (source[i] === '\\') {
      const next = source[i + 1] ?? '';
      if (next === 'n') value += '\n';
      else if (next === 't') value += '\t';
      else value += next;
      i += 2;
      continue;
    }
    if (source[i] === quote) return value;
    value += source[i];
    i++;
  }
  return undefined;
}

function skipValue(source: string, i: number): number {
  i = skipWs(source, i);
  let paren = 0;
  let brace = 0;
  let bracket = 0;

  while (i < source.length) {
    if (isQuote(source[i])) {
      i = skipString(source, i);
      continue;
    }
    const c = source[i];
    if (c === '(') paren++;
    else if (c === ')') paren = Math.max(0, paren - 1);
    else if (c === '{') brace++;
    else if (c === '}') {
      if (brace === 0 && paren === 0 && bracket === 0) return i;
      brace = Math.max(0, brace - 1);
    } else if (c === '[') bracket++;
    else if (c === ']') bracket = Math.max(0, bracket - 1);
    else if (c === ',' && paren === 0 && brace === 0 && bracket === 0) {
      return i;
    }
    i++;
  }

  return i;
}

export function sliceBraces(source: string, open: number): string {
  let depth = 0;
  let i = open;
  while (i < source.length) {
    if (isQuote(source[i])) {
      i = skipString(source, i);
      continue;
    }
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(open, i + 1);
    }
    i++;
  }
  return source.slice(open);
}

export function stripComments(code: string): string {
  let out = '';
  let i = 0;

  while (i < code.length) {
    if (isQuote(code[i])) {
      const end = skipString(code, i);
      out += code.slice(i, end);
      i = end;
      continue;
    }
    if (code[i] === '/' && code[i + 1] === '/') {
      const next = code.indexOf('\n', i);
      i = next === -1 ? code.length : next;
      out += '\n';
      continue;
    }
    if (code[i] === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      out += ' ';
      continue;
    }
    out += code[i];
    i++;
  }

  return out;
}

export function skipString(code: string, i: number): number {
  const quote = code[i];
  i++;

  if (quote !== '`') {
    while (i < code.length) {
      if (code[i] === '\\') {
        i += 2;
        continue;
      }
      if (code[i] === quote) return i + 1;
      i++;
    }
    return i;
  }

  while (i < code.length) {
    if (code[i] === '\\') {
      i += 2;
      continue;
    }
    if (code[i] === '`') return i + 1;
    if (code[i] === '$' && code[i + 1] === '{') {
      i += 2;
      let depth = 1;
      while (i < code.length && depth > 0) {
        if (isQuote(code[i])) {
          i = skipString(code, i);
          continue;
        }
        if (code[i] === '{') depth++;
        else if (code[i] === '}') depth--;
        if (depth > 0) i++;
      }
      continue;
    }
    i++;
  }

  return i;
}

export function skipWs(source: string, i: number): number {
  while (i < source.length && /\s/.test(source[i])) i++;
  return i;
}

export function matchesWord(source: string, i: number, word: string): boolean {
  if (!source.startsWith(word, i)) return false;
  const before = source[i - 1] ?? '';
  const after = source[i + word.length] ?? '';
  return !isIdent(before) && !isIdent(after);
}

export function isSingleEquals(source: string, i: number): boolean {
  return source[i] === '=' && source[i + 1] !== '=' && source[i + 1] !== '>';
}

export function isQuote(char: string | undefined): boolean {
  return char === '"' || char === "'" || char === '`';
}

function isIdent(char: string): boolean {
  return /[A-Za-z0-9_$]/.test(char);
}
