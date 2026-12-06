import fs from 'fs';
import { pathToFileURL } from 'url';
import type { ManodxConfig } from './types';
import { defaultConfig } from './types';
import { resolveInside } from './paths';
import { parseConfigSource, sanitizeAi } from './parse-config-source';

export async function loadProjectConfig(
  root: string,
  configPath = 'manodx.config.ts',
): Promise<ManodxConfig> {
  const fullPath = resolveInside(root, configPath);
  if (!fs.existsSync(fullPath)) {
    return defaultConfig;
  }

  try {
    const configModule = await import(pathToFileURL(fullPath).href);
    const loaded = configModule.default as Partial<ManodxConfig> | undefined;
    if (!loaded) return defaultConfig;
    return warnAndReturn(configFromModule(loaded));
  } catch {
    const source = fs.readFileSync(fullPath, 'utf-8');
    return warnAndReturn(parseConfigSource(source));
  }
}

function configFromModule(loaded: Partial<ManodxConfig>): {
  config: ManodxConfig;
  warnings: string[];
} {
  const warnings: string[] = [];
  const { ai, components, ...rest } = loaded;
  const config: ManodxConfig = {
    ...defaultConfig,
    ...rest,
    components: components ?? defaultConfig.components,
  };
  const sanitized = sanitizeAi(ai, warnings);
  if (sanitized) config.ai = sanitized;
  else delete config.ai;
  return { config, warnings };
}

function warnAndReturn(parsed: {
  config: ManodxConfig;
  warnings: string[];
}): ManodxConfig {
  for (const warning of parsed.warnings) {
    console.warn(`[manodx] ${warning}`);
  }
  return parsed.config;
}
