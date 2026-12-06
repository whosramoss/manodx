export class ProviderStreamError extends Error {
  constructor(detail: 'invalid stream event' | 'incomplete stream') {
    super(`ProviderStreamError: ${detail}`);
    this.name = 'ProviderStreamError';
  }
}

type LineEffect =
  | { kind: 'ignore' }
  | { kind: 'done' }
  | { kind: 'invalid' }
  | { kind: 'token'; text: string };

export async function* readSseStream(
  response: Response,
  tokenFrom: (data: unknown) => string | undefined,
): AsyncIterable<string> {
  yield* readLines(response, (line) => interpretSse(line, tokenFrom));
}

export async function* readJsonLines(
  response: Response,
  tokenFrom: (data: unknown) => string | undefined,
): AsyncIterable<string> {
  yield* readLines(response, (line) => interpretJsonLine(line, tokenFrom));
}

export async function* readGeminiStream(response: Response): AsyncIterable<string> {
  const reader = response.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    buffer = yield* takeGeminiChunk(buffer);
  }

  const rest = buffer.trim();
  if (rest.length === 0 || rest === '[DONE]') return;

  let data: unknown;
  try {
    data = JSON.parse(rest);
  } catch {
    throw new ProviderStreamError('incomplete stream');
  }
  if (!Array.isArray(data)) {
    throw new ProviderStreamError('invalid stream event');
  }
  for (const text of geminiTexts(data)) yield text;
}

async function* readLines(
  response: Response,
  interpret: (line: string) => LineEffect,
): AsyncIterable<string> {
  const reader = response.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = '';
  let invalidEvents = 0;
  let stopped = false;

  while (!stopped) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const raw of lines) {
      const effect = interpret(stripCarriageReturn(raw));
      if (effect.kind === 'token') yield effect.text;
      else if (effect.kind === 'invalid') invalidEvents += 1;
      else if (effect.kind === 'done') {
        stopped = true;
        buffer = '';
        break;
      }
    }
  }

  const rest = stripCarriageReturn(buffer);
  if (!stopped && rest.length > 0 && rest !== '[DONE]' && rest !== 'data: [DONE]') {
    throw new ProviderStreamError('incomplete stream');
  }
  if (invalidEvents > 0) {
    throw new ProviderStreamError('invalid stream event');
  }
}

function interpretSse(
  line: string,
  tokenFrom: (data: unknown) => string | undefined,
): LineEffect {
  if (line.length === 0 || line.startsWith(':')) return { kind: 'ignore' };
  if (!line.startsWith('data:')) return { kind: 'ignore' };

  const payload = line.slice('data:'.length).trimStart();
  if (payload === '[DONE]') return { kind: 'done' };

  let data: unknown;
  try {
    data = JSON.parse(payload);
  } catch {
    return { kind: 'invalid' };
  }

  const text = tokenFrom(data);
  return text ? { kind: 'token', text } : { kind: 'ignore' };
}

function interpretJsonLine(
  line: string,
  tokenFrom: (data: unknown) => string | undefined,
): LineEffect {
  if (line.length === 0 || line.startsWith(':')) return { kind: 'ignore' };
  if (line === '[DONE]' || line === 'data: [DONE]') return { kind: 'done' };

  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    return { kind: 'invalid' };
  }

  const text = tokenFrom(data);
  return text ? { kind: 'token', text } : { kind: 'ignore' };
}

function* takeGeminiChunk(buffer: string): Generator<string, string> {
  const trimmed = buffer.trim();
  if (trimmed.length === 0 || trimmed === '[DONE]') return '';

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return buffer;
  }
  if (!Array.isArray(data)) return buffer;

  for (const text of geminiTexts(data)) yield text;
  return '';
}

function geminiTexts(items: unknown[]): string[] {
  const texts: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const text = (item as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>;
    }).candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text === 'string' && text.length > 0) texts.push(text);
  }
  return texts;
}

function stripCarriageReturn(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}
