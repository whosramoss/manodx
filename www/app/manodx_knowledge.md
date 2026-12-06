---
type: page
title: Manodx Knowledge
description: Index, search, and answer from the Markdown that already builds the site
tag: manodx
tags: knowledge, search
---

This page is the knowledge contract. The home page, the grammar guide, the front matter guide, and the component guide are the framework, and they are also documents the index can read. `manodx ai` loads `manodx.config.ts` from the project root and writes a local index. Chunking, metadata, extractive summaries, export, BM25 search, and retrieval eval run without an API key.

`normalizeMarkdown`, `chunkDocument`, `extractMetadata`, `buildIndex`, `search`, and `query` are exported from `manodx/ai`. They are not on the `manodx` entry.

<ManoCallout label="tip" title="Local index">
`.manodx/` holds the chunk text and, when a provider embedded them, the vectors. `manodx build` writes `dist/` and does not copy `.manodx/`. `manodx init` adds `.manodx` to `.gitignore`.
</ManoCallout>

## Commands

| Command | What you get |
| :------ | :----------- |
| `manodx ai index [dir]` | `.manodx/index.json`, or `ai.outDir` when set |
| `manodx ai summarize <file>` | The first paragraph, or a streamed summary |
| `manodx ai summarize <file> --sections` | One paragraph per heading |
| `manodx ai export --format <fmt>` | `rag`, `llms`, `agent`, `markdown`, or `summary` |
| `manodx ai query "<question>"` | Matching chunks, or a grounded answer |
| `manodx ai eval <file.json>` | Hit rate and MRR, written next to the index |

`ai.outDir` cannot be `dist/`, the content directory, or a folder inside either of them. A path that leaves the project root is rejected.

```ts
ai: {
  provider: "openai", // openai | anthropic | gemini | ollama
  model: "gpt-4o-mini",
  outDir: ".manodx",
  storeText: true,
}
```

`storeText` defaults to `true`. `false` omits chunk `text` and keeps id, file, route, heading path, position, and embedding. Lexical search then warns and returns nothing.

## What a chunk keeps

The chunker follows headings. A code fence, a table, a list, or a `Mano*` component stays inside one chunk. Each chunk has `headingPath` and `position.startLine` / `position.endLine`.

Metadata comes from the title, the first paragraph, the headings, the route folder, and comma-separated front matter tags (`tags: knowledge, search`). No network call is required. Each indexed document also stores an extractive `sectionSummaries` entry: the first paragraph of that heading.

## With and without a provider

| Step | No `ai.provider` | With a provider and its env var |
| :--- | :--------------- | :------------------------------- |
| Index | Chunks and metadata, no `embedding` | `openai`, `gemini`, and `ollama` fill vectors. Anthropic does not. |
| Summarize | First paragraph of the file | Tokens stream to the terminal |
| `--sections` | First paragraph of each heading | One generated paragraph per heading |
| Query | File, heading path, and line range | Hybrid rank when the index has a vector. The answer replaces a path-like token that is not a retrieved id, file, or route. |
| Eval | Hit rate and MRR on BM25 | Same metrics. The report does not grade the prose. |

| Provider | Environment variable | Embeddings |
| :------- | :------------------- | :--------- |
| `openai` | `OPENAI_API_KEY` | `text-embedding-3-small` |
| `anthropic` | `ANTHROPIC_API_KEY` | none |
| `gemini` | `GEMINI_API_KEY` | `text-embedding-004` |
| `ollama` | `OLLAMA_HOST` | the chat model |

Ollama defaults to `http://localhost:11434`. The value must be an `http` or `https` origin with no user info.

## Search

`search` ranks chunk text with BM25 and returns a score and highlights. `vectorSearch` ranks by cosine similarity. `hybridSearch` mixes the two, with `alpha` defaulting to `0.5`. `filePattern` is a glob of at most 128 characters. `*` and `?` do not cross `/`.

```ts
import { search } from "manodx/ai";

const hits = search(index, "How does authentication work?", { limit: 5 });
```

Without a provider, `manodx ai query` prints the hits. With a provider, the generated answer is checked against those hits. `docs/secreto.md`, when it is not one of them, becomes `[fonte fora do índice]`.

## Export and eval

| Format | File |
| :----- | :--- |
| `rag` | `chunks.jsonl`, one object per chunk. `embedding` is included only when the chunk has a vector. |
| `llms` | `llms.txt` |
| `agent` | `agent.json` |
| `markdown` | `.normalized.md` files |
| `summary` | `summaries.json`, with `sections` when the index has them |

`manodx ai eval ./eval.json` scores `expectedFiles` and `expectedHeadings`. It does not rebuild a missing index. The report is `eval.json` next to `index.json`.

## Limits

The index stops at 2000 chunks. An embedding batch also stops at 200000 characters. `summarize` refuses a document or section over 100000 characters. `query` and `eval` refuse a question over 2000 characters. A provider call times out after 30 seconds.

A model-written section summary exists only when you pass `--sections`. The index itself keeps the extractive paragraph.
