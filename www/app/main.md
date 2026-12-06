---
title: Manodx
description: Index, search, and answer from the Markdown that renders the site
thumbnail: ./assets/logo.svg
badge: AI
showSwitchButtonTheme: true
---

<ManoWarning>
The `.md` file is the corpus and the application. One source, two uses.
</ManoWarning>

**MANODX** takes the Markdown you already write and makes it a knowledge source. `manodx ai` indexes that text, searches it, and answers from it. The same files still render the site: parser, routes, and `Mano*` components stay in the page you are reading.

No model is required to chunk a document, extract metadata, export, search with BM25, or score retrieval. A provider is only used for embeddings, a streamed summary, or a generated answer.

## Knowledge

| Command | Result |
| :------ | :----- |
| `manodx ai index` | `.manodx/index.json` with chunks and local metadata |
| `manodx ai query "<question>"` | Matching chunks, or a grounded answer |
| `manodx ai summarize <file>` | First paragraph, or a streamed summary |
| `manodx ai summarize <file> --sections` | One paragraph per heading |
| `manodx ai export --format rag` | `chunks.jsonl`. Also `llms`, `agent`, `markdown`, `summary` |
| `manodx ai eval <file.json>` | Hit rate and MRR next to the index |

<ManoCallout label="tip" title="Local index">
`.manodx/` holds chunk text and, when present, embeddings. `manodx build` writes `dist/` and does not copy that folder.
</ManoCallout>

The reference below is the full contract: commands, chunks, providers, search, export, and limits. It is a live page in this site, so it is also part of the corpus.

<ManoCard file="manodx_knowledge.md" />

## The framework underneath

There is no `remark`, `unified`, or `markdown-it`. The parser, front matter, renderer, and file router are TypeScript written for this flow. The result is an in-memory document graph, routes derived from paths, and HTML from the AST.

1. Read each `.md` file as text
2. Split the `---` front-matter block from the body
3. Parse Markdown into an AST (blocks, then inline)
4. Resolve `Mano*` tags in the component registry
5. Render HTML and wire file-based navigation

The router treats `main.md` as the root. Folders become sections. A `<ManoCard file="…">` opens another document without leaving the app. `type: home` means there is no parent page, so the root has no back button.

The body accepts ordinary Markdown (headings, lists, tables, fences, quotes, emphasis, links) and the built-in tags `<ManoCallout>`, `<ManoBadge>`, `<ManoWarning>`, and `<ManoCard>`. Front matter feeds the header: `title`, `description`, `thumbnail`, `badge`, `tag`, `showSwitchButtonTheme`.

<ManoCallout label="note" title="One source">
The file you edit is the file the parser sees, and the file the index reads. There is no second template for the page or the corpus.
</ManoCallout>

## Site reference

These pages document the framework the index is built on. Each one is parsed by the same pipeline as this home file.

<ManoCard file="markdown_cases.md" />
<ManoCard file="manodx_frontmatter.md" />
<ManoCard file="manodx_components.md" />

## Example

A full article that mixes headings, tables, fences, callouts, and badges, then opens a second sheet with `<ManoCard>`. Use it as a content template. The knowledge contract stays on the page above.

<ManoCard file="example/main.md" />
