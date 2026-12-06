import type { ComponentRenderer } from "../index";

export interface AiConfig {
  provider?: 'openai' | 'anthropic' | 'gemini' | 'ollama';
  model?: string;
  outDir?: string;
  storeText?: boolean;
}

export interface ManodxConfig {
  title: string;
  description: string;
  contentDir: string;
  contentMarker: string;
  indexFile: string;
  components: Record<string, ComponentRenderer>;
  ai?: AiConfig;
}

export const defaultConfig: ManodxConfig = {
  title: "manodx",
  description: "Websites rendered by the manodx framework",
  contentDir: "app",
  contentMarker: "/app/",
  indexFile: "main.md",
  components: {},
};
