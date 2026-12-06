<h1>
  <p align="center">
    <img src="https://manodx.whosramoss.com/assets/android-chrome-512x512.png" alt="logo" width="128">
    <br>manodx
  </p>
</h1>

<p align="center">
  <b>MANODX</b> (<i>Markdown As Native Output</i>) turns Markdown into structured knowledge for websites, LLMs, and agents.
  <br /> <br />
  <a href="#how-to-install">Install</a>
  ·
  <a href="#usage">Usage</a>
  ·
  <a href="#ai-knowledge">AI knowledge</a>
  ·
  <a href="#features">Features</a>
</p>

<p align="center">
  <a href="https://manodx.whosramoss.com">Live demo</a>
</p>

---

## How to Install

```bash
npx manodx init my-site
cd my-site
npm install
npm run dev
```

Open `http://localhost:4554` to see your site.

## Usage

### Project structure

```
my-site/
├── app/
│   └── main.md          # Home page
├── assets/              # Your images, logos, etc.
├── manodx.config.ts     # Site configuration
└── package.json
```

### Commands

| Command           | Description                      |
| ----------------- | -------------------------------- |
| `npm run dev`     | Start dev server with hot reload |
| `npm run build`   | Generate static site in `dist/`  |
| `npm run preview` | Preview the production build     |

### Adding pages

Create `.md` files in the `app/` directory:

```
app/
├── main.md          # / (home)
├── about.md         # /about
└── docs/
    ├── main.md      # /docs
    └── guide.md     # /docs/guide
```

### Configuration

```typescript
// manodx.config.ts
import { type ManodxConfig, defaultConfig } from "manodx";

export default {
  ...defaultConfig,
  title: "My Site",
  description: "Built with manodx",
};
```

## AI knowledge

`init`, `dev`, `build`, and `preview` stay as they are. `.manodx/` is a local artifact: it contains the chunk text and, when embeddings were computed, the vectors. `manodx build` writes only `dist/` and does not copy `.manodx/`. The knowledge API loads from `manodx/ai`, separate from the `manodx` entry.

### AI commands

| Command                                 | Description                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `manodx ai index [dir]`                 | Write `.manodx/index.json` (or `ai.outDir`) with chunks and local metadata     |
| `manodx ai summarize <file>`            | Print a document summary                                                       |
| `manodx ai summarize <file> --sections` | Print one summary per heading                                                  |
| `manodx ai export --format rag`         | Write `chunks.jsonl`. Also `llms`, `agent`, `markdown`, and `summary`          |
| `manodx ai query "<question>"`          | Search the index and answer from the matching chunks                           |
| `manodx ai eval <file.json>`            | Score retrieval with hit rate and MRR. The report is written next to the index |

Indexing, chunking, metadata, extractive section summaries, export, BM25 search, and `ai eval` run without an API key. Without `ai.provider`, `summarize` prints the first paragraph and `query` lists each source with file, heading, and line range.

A streamed summary, a model-written section summary, embeddings, and a generated answer need `ai.provider` in `manodx.config.ts` plus the matching env var: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, or `OLLAMA_HOST`.

```typescript
// manodx.config.ts
export default {
  ...defaultConfig,
  title: "My Site",
  description: "Built with manodx",
  ai: {
    provider: "openai", // openai | anthropic | gemini | ollama
  },
};
```

`openai`, `gemini`, and `ollama` fill `embedding` during `ai index`. An Anthropic index has no vectors, so search stays lexical. `ai query` uses hybrid ranking when the index has at least one vector and the provider can embed the question. A generated answer cites only chunk ids present in the index.

```typescript
import { normalizeMarkdown, chunkDocument, search, query } from "manodx/ai";
```

## Features

- **Custom Markdown parser** — No external dependencies (remark, unified, etc.)
- **MDX components** — Use `<ManoCallout>`, `<ManoBadge>`, `<ManoCard>`, `<ManoWarning>` or create your own
- **File-based routing** — `app/docs/guide.md` becomes `/docs/guide`
- **Frontmatter support** — Title, description, thumbnail, badge, theme switch
- **Light/dark theme** — Built-in toggle with localStorage persistence
- **Page transitions** — Smooth fade animations (respects reduced motion)
- **Zero-config assets** — Favicons and OG images included by default
- **Dev server** — Hot reload with SSE
- **Static builder** — Hashed assets for production
- **AI-ready Markdown** — `normalizeMarkdown` produces stable Markdown. Code fences stay closed and MDX components become named blocks
- **Semantic chunks** — `chunkDocument` follows headings and keeps fences, tables, lists, and components intact, with `headingPath` and line ranges
- **Local metadata** — Title, first paragraph, headings, route folder, and comma-separated front matter tags, with no external call
- **Knowledge index** — `.manodx/index.json` stores those chunks and an extractive summary for each section
- **Search** — BM25 with score and highlights. Vector and hybrid ranking (`alpha` 0.5) when embeddings exist
- **Answers with sources** — `query` lists chunks offline, or generates an answer that cites only ids in the index
- **Exports** — `chunks.jsonl`, `llms.txt`, `agent.json`, normalized Markdown, and `summaries.json`
- **Retrieval eval** — Hit rate and MRR against `expectedFiles` and `expectedHeadings`. It does not grade generated prose
- **Optional providers** — OpenAI, Anthropic, Gemini, and Ollama through `fetch`, used only when `ai.provider` is set
