import { embeddingsInOrder, type EmbeddingItem } from './embeddings';
import { fetchProvider } from './http';
import { readGeminiStream, readJsonLines, readSseStream } from './stream';
import { assertGeminiModel, assertModelName } from './model-name';
import { defaultModel, resolveOllamaHost } from './provider-info';

export type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'ollama';

export interface KnowledgeProvider {
  readonly id: ProviderId;
  complete(prompt: string): AsyncIterable<string>;
  embed?(texts: string[]): Promise<number[][]>;
}

export class OpenAIProvider implements KnowledgeProvider {
  readonly id = 'openai' as const;
  private apiKey: string;
  private model: string;
  
  constructor(model?: string) {
    this.apiKey = process.env.OPENAI_API_KEY ?? '';
    this.model = model ?? defaultModel('openai');
    assertModelName(this.model);

    if (!this.apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
  }
  
  async *complete(prompt: string): AsyncIterable<string> {
    const response = await fetchProvider('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        stream: true,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }
    
    yield* readSseStream(response, (data) => {
      const content = (data as { choices?: Array<{ delta?: { content?: unknown } }> }).choices?.[0]?.delta?.content;
      return typeof content === 'string' ? content : undefined;
    });
  }
  
  async embed(texts: string[]): Promise<number[][]> {
    const response = await fetchProvider('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'text-embedding-3-small',
        input: texts,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }
    
    const data = await response.json() as { data?: EmbeddingItem[] };
    if (!Array.isArray(data.data)) {
      throw new Error('Embedding index missing or repeated');
    }
    return embeddingsInOrder(data.data, texts.length);
  }
}

export class AnthropicProvider implements KnowledgeProvider {
  readonly id = 'anthropic' as const;
  private apiKey: string;
  private model: string;
  
  constructor(model?: string) {
    this.apiKey = process.env.ANTHROPIC_API_KEY ?? '';
    this.model = model ?? defaultModel('anthropic');
    assertModelName(this.model);

    if (!this.apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required');
    }
  }
  
  async *complete(prompt: string): AsyncIterable<string> {
    const response = await fetchProvider('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        messages: [{ role: 'user', content: prompt }],
        stream: true,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Anthropic API error: ${response.status}`);
    }
    
    yield* readSseStream(response, (data) => {
      if (!data || typeof data !== 'object') return undefined;
      const event = data as { type?: unknown; delta?: { text?: unknown } };
      if (event.type !== 'content_block_delta') return undefined;
      return typeof event.delta?.text === 'string' ? event.delta.text : undefined;
    });
  }
}

const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';

function geminiEndpoint(model: string, method: string): string {
  return `${GEMINI_ORIGIN}/v1beta/models/${encodeURIComponent(model)}:${method}`;
}

export class GeminiProvider implements KnowledgeProvider {
  readonly id = 'gemini' as const;
  private apiKey: string;
  private model: string;
  
  constructor(model?: string) {
    this.apiKey = process.env.GEMINI_API_KEY ?? '';
    this.model = model ?? defaultModel('gemini');
    assertGeminiModel(this.model);

    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
  }

  async *complete(prompt: string): AsyncIterable<string> {
    const url = geminiEndpoint(this.model, 'streamGenerateContent');

    const response = await fetchProvider(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }
    
    yield* readGeminiStream(response);
  }
  
  async embed(texts: string[]): Promise<number[][]> {
    const embeddingModel = 'text-embedding-004';
    assertGeminiModel(embeddingModel);
    const results: number[][] = [];

    for (const text of texts) {
      const url = geminiEndpoint(embeddingModel, 'embedContent');

      const response = await fetchProvider(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          content: { parts: [{ text }] },
        }),
      });
      
      if (!response.ok) {
        throw new Error(`Gemini API error: ${response.status}`);
      }
      
      const data = await response.json() as { embedding?: { values?: number[] } };
      const values = data.embedding?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new Error('Gemini embedding missing');
      }
      results.push(values);
    }
    
    return results;
  }
}

export class OllamaProvider implements KnowledgeProvider {
  readonly id = 'ollama' as const;
  private host: string;
  private model: string;
  
  constructor(model?: string) {
    this.host = resolveOllamaHost();
    this.model = model ?? defaultModel('ollama');
    assertModelName(this.model);
  }
  
  async *complete(prompt: string): AsyncIterable<string> {
    const response = await fetchProvider(`${this.host}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        prompt,
        stream: true,
      }),
    });
    
    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`);
    }
    
    yield* readJsonLines(response, (data) => {
      const text = (data as { response?: unknown }).response;
      return typeof text === 'string' ? text : undefined;
    });
  }
  
  async embed(texts: string[]): Promise<number[][]> {
    const results: number[][] = [];
    
    for (const text of texts) {
      const response = await fetchProvider(`${this.host}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt: text,
        }),
      });
      
      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }
      
      const data = await response.json() as { embedding?: number[] };
      if (!Array.isArray(data.embedding) || data.embedding.length === 0) {
        throw new Error('Ollama embedding missing');
      }
      results.push(data.embedding);
    }
    
    return results;
  }
}
