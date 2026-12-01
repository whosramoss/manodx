import fs from 'fs';
import path from 'path';
import type { AiConfig, ManodxConfig } from './types';
import { defaultConfig } from './types';

const PROVIDERS = ['openai', 'anthropic', 'gemini', 'ollama'] as const;

export async function loadProjectConfig(
  root: string,
  configPath = 'manodx.config.ts'
): Promise<ManodxConfig> {
  const fullPath = path.resolve(root, configPath);
  if (!fs.existsSync(fullPath)) {
    return defaultConfig;
  }

  try {
    const configUrl = `file://${fullPath.replace(/\\/g, '/')}`;
    const configModule = await import(configUrl);
    const loaded = configModule.default as Partial<ManodxConfig> | undefined;
    if (!loaded) return defaultConfig;
    return {
      ...defaultConfig,
      ...loaded,
      components: loaded.components ?? defaultConfig.components,
    };
  } catch {
    return parseConfigSource(fs.readFileSync(fullPath, 'utf-8'));
  }
}

function parseConfigSource(code: string): ManodxConfig {
  const title = matchString(code, 'title');
  const description = matchString(code, 'description');
  const contentDir = matchString(code, 'contentDir');
  const provider = matchString(code, 'provider');
  const model = matchString(code, 'model');
  const outDir = matchString(code, 'outDir');

  const ai: AiConfig = {};
  if (provider && (PROVIDERS as readonly string[]).includes(provider)) {
    ai.provider = provider as AiConfig['provider'];
  }
  if (model) ai.model = model;
  if (outDir) ai.outDir = outDir;

  return {
    ...defaultConfig,
    title: title ?? defaultConfig.title,
    description: description ?? defaultConfig.description,
    contentDir: contentDir ?? defaultConfig.contentDir,
    ...(Object.keys(ai).length > 0 ? { ai } : {}),
  };
}

function matchString(code: string, key: string): string | undefined {
  return code.match(new RegExp(`${key}:\\s*['"]([^'"]+)['"]`))?.[1];
}
