# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-01

### Added

- `manodx/ai` entry with `normalizeMarkdown`, `chunkDocument`, `extractMetadata`, `buildIndex`, `summarize`, `summarizeSections`, `search`, `vectorSearch`, `hybridSearch`, `query`, and `evaluate`. The entry is separate from `manodx`.
- CLI commands `manodx ai index`, `manodx ai summarize`, `manodx ai summarize --sections`, `manodx ai export`, `manodx ai query`, and `manodx ai eval`. The `ai` group reads `manodx.config.ts` from the current directory.
- Knowledge index at `.manodx/index.json`, or `ai.outDir` when set. `.manodx/` is gitignored, including the `.gitignore` written by `manodx init`. `ai.outDir` cannot be inside `dist/` or the content directory. `storeText` defaults to true; `false` omits chunk `text`. Chunks follow headings and keep code fences, tables, lists, and MDX components intact. Each chunk has `headingPath` and optional `position.startLine` / `position.endLine`.
- Local metadata from the title, the first paragraph, headings, the route folder, and comma-separated front matter tags. Each indexed document also stores an extractive `sectionSummaries` entry (first paragraph per heading).
- `buildIndex` fills `embedding` in batches of 64 when the provider implements `embed`, and refuses a batch over 200000 characters or an index over 2000 chunks. OpenAI uses `text-embedding-3-small`, Gemini uses `text-embedding-004`, and Ollama uses the chat `model`. Anthropic leaves `embedding` absent.
- `search` ranks chunk text with BM25 and returns score and highlights. `vectorSearch` ranks by cosine similarity. `hybridSearch` mixes the two scores with `alpha` defaulting to `0.5`. `filePattern` is a glob of at most 128 characters; `*` and `?` do not cross `/`. `query` uses hybrid ranking when the index has at least one vector and the provider implements `embed`. Otherwise it uses BM25.
- Without a provider, `summarize` and `summarize --sections` print the first paragraph, and `ai query` lists each source with file, heading path, and line range. With a provider, summaries stream through `fetch`, `--sections` writes one paragraph per heading, and a generated answer replaces a path-like token that is not a retrieved chunk id, file, or route.
- Retrieval eval (`ai eval`) scores a golden set with hit rate and MRR from `expectedFiles` and `expectedHeadings`, and writes `eval.json` next to the index. It does not grade generated prose and does not rebuild a missing index.
- Export formats `rag` (`chunks.jsonl`), `llms` (`llms.txt`), `agent`, `markdown`, and `summary` (`summaries.json`). `chunks.jsonl` includes `embedding` when present. `summaries.json` includes `sections` when the index has `sectionSummaries`.
- Optional `ai` block on `ManodxConfig` (`provider`, `model`, `outDir`, `storeText`) and a `KnowledgeProvider` for OpenAI, Anthropic, Gemini, and Ollama, implemented with `fetch` (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OLLAMA_HOST`). `OLLAMA_HOST` must be an `http` or `https` origin with no user info. The default remains `http://localhost:11434`.
- Optional `position` on each semantic chunk. `BuildIndexOptions` accepts an optional `provider`.

### Changed

- CLI help lists the `ai` command group.
- `manodx build` still writes the static site to `dist/` and leaves `.manodx/` untouched.

### Security

- Config, index, summarize, eval, and Markdown export paths must stay inside the project root. The index is validated before use. Markdown export cannot write outside its output directory.
- The Gemini API key is sent in the `x-goog-api-key` header. Provider requests time out after 30 seconds and do not follow redirects. A stream that cannot be parsed fails the command.
- `summarize` refuses a document or section over 100000 characters. `query` and `eval` refuse a question over 2000 characters.

## [1.0.2] - 2026-09-10

### Fixed

- Remove duplicate shebang in the CLI bundle that caused `SyntaxError: Invalid or unexpected token`
- Resolve framework assets, CSS, runtime, and browser bundle from `dist/` when the package is installed from npm (no longer requires `src/` at runtime)

### Changed

- Prebuild `dist/browser/framework.js` and `dist/browser/runtime.js` during package build

## [1.0.1] - 2026-09-10

### Fixed

- Resolve ESM module paths so `npx manodx` works without extensionless import errors

## [1.0.0] - 2026-09-10

### Added

- Custom Markdown/MDX pipeline: AST, inline/block parser, frontmatter, HTML renderer
- File-based routing and document registry (`app/` content dir)
- Built-in components: `ManoCallout`, `ManoBadge`, `ManoWarning`, `ManoCard`
- `SiteApp` with unified header, light/dark theme, and fade page transitions
- CLI: `manodx init`, `dev`, `build`, `preview`
- Dev server (SSE live reload) and static builder with hashed assets
- Framework default favicons/OG thumbnail with site asset override
- Demo site under `www/` and API docs under `docs/API.md`

### Notes

- First stable release of the framework.

## [0.0.0] - 2026-07-23

### Added

- Initial public release of `manodx`.

[2.0.0]: https://github.com/whosramoss/manodx/releases/tag/v2.0.0
[1.0.2]: https://github.com/whosramoss/manodx/releases/tag/v1.0.2
[1.0.1]: https://github.com/whosramoss/manodx/releases/tag/v1.0.1
[1.0.0]: https://github.com/whosramoss/manodx/releases/tag/v1.0.0
[0.0.0]: https://github.com/whosramoss/manodx/releases/tag/v0.0.0
