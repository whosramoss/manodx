import { embeddingsInOrder, type EmbeddingItem } from './embeddings';
import { fetchProvider } from './http';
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
    
    const reader = response.body?.getReader();
    if (!reader) return;
    
    const decoder = new TextDecoder();
    let buffer = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      
      for (const line of lines) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
          try {
            const data = JSON.parse(line.slice(6));
            const content = data.choices?.[0]?.delta?.content;
            if (content) yield content;
          } catch {}
        }
      }
    }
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
    
    const reader = response.body?.getReader();
    if (!reader) return;
    
    const decoder = new TextDecoder();
    let buffer = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'content_block_delta') {
              const text = data.delta?.text;
              if (text) yield text;
            }
          } catch {}
        }
      }
    }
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
    
    const reader = response.body?.getReader();
    if (!reader) return;
    
    const decoder = new TextDecoder();
    let buffer = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });

      try {
        const data = JSON.parse(buffer);
        if (Array.isArray(data)) {
          for (const item of data) {
            const text = item.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) yield text;
          }
          buffer = '';
        }
      } catch {}
    }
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
    
    const reader = response.body?.getReader();
    if (!reader) return;
    
    const decoder = new TextDecoder();
    let buffer = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      
      for (const line of lines) {
        if (line.trim()) {
          try {
            const data = JSON.parse(line);
            if (data.response) yield data.response;
          } catch {}
        }
      }
    }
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
