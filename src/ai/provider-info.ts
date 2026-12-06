import type { ProviderId } from './provider';

const DEFAULT_MODELS: Record<ProviderId, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-haiku-20240307',
  gemini: 'gemini-1.5-flash',
  ollama: 'llama3.2',
};

const PROVIDER_HOSTS: Record<Exclude<ProviderId, 'ollama'>, string> = {
  openai: 'api.openai.com',
  anthropic: 'api.anthropic.com',
  gemini: 'generativelanguage.googleapis.com',
};

export function defaultModel(id: ProviderId): string {
  return DEFAULT_MODELS[id];
}

const BLOCKED_OLLAMA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
]);

export function resolveOllamaHost(
  raw = process.env.OLLAMA_HOST ?? 'http://localhost:11434',
): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Invalid OLLAMA_HOST');
  }

  const hostname = url.hostname.replace(/\.$/, '').toLowerCase();
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    hostname.length === 0 ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    BLOCKED_OLLAMA_HOSTS.has(hostname)
  ) {
    throw new Error('Invalid OLLAMA_HOST');
  }

  return url.origin;
}

export function providerHost(id: ProviderId): string {
  if (id !== 'ollama') return PROVIDER_HOSTS[id];
  return new URL(resolveOllamaHost()).host;
}

export function logProvider(id: ProviderId, model?: string): void {
  const resolved = model && model.length > 0 ? model : defaultModel(id);
  console.log(
    `[manodx] Provider: ${id} host=${providerHost(id)} model=${resolved}`,
  );
}
