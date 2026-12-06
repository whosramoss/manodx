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

export function providerHost(id: ProviderId): string {
  if (id !== 'ollama') return PROVIDER_HOSTS[id];

  const raw = process.env.OLLAMA_HOST ?? 'http://localhost:11434';
  try {
    return new URL(raw).host;
  } catch {
    return 'localhost:11434';
  }
}

export function logProvider(id: ProviderId, model?: string): void {
  const resolved = model && model.length > 0 ? model : defaultModel(id);
  console.log(
    `[manodx] Provider: ${id} host=${providerHost(id)} model=${resolved}`,
  );
}
