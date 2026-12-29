# manodx

Markdown becomes a site and a knowledge source for people, models, and agents.

manodx publishes Markdown as a static site and turns the same material into an index for search, cited answers, export, and retrieval measurement.

- Site: https://manodx.whosramoss.com
- About: https://manodx.whosramoss.com/about.md
- Contact: https://manodx.whosramoss.com/contact.md
- Terms: https://manodx.whosramoss.com/terms.md
- Docs: https://github.com/whosramoss/manodx/blob/main/docs/API.md
- GitHub: https://github.com/whosramoss/manodx
- Npm: https://www.npmjs.com/package/manodx

## From a file to a cited answer

1. File — The file path becomes the page.
2. Page — Headings keep code and tables whole.
3. Chunk — Each piece remembers its lines.
4. Index — The index sits beside the site.
5. Answer — An answer comes back with its source.

## The site

Writing stays in Markdown. The package delivers the page, the route, the theme, and the static publish. The same read of the file prepares the text a model can use.

### A route from the file path

Home is the main file in the content folder. A guide in a subfolder becomes the matching address. The folder layout is the site layout.

### A page with its shell

Header, a light and dark theme stored in the browser, and a fade between pages. Someone who prefers less motion does not get the animation.

### Blocks inside the text

A callout, a warning, a badge, and a card can be marked in the document, or you can register a block of your own. The text stays the source.

### Data at the top of the file

Title, description, image, badge, and theme sit at the top of the Markdown. The page and the knowledge index read that same header.

### Reload while you write

The development server watches the files and refreshes the browser when the Markdown changes. The local address uses port 4554.

### A static site to publish

The build writes the output folder with media named by a hash. A favicon and a share image ship with the project and can be replaced.

## What you get

The same material becomes an index that searches, cites, exports, and measures retrieval. A model key stays optional.

### Stable text for a model

The Markdown comes out predictable. A code fence stays closed, and a block in the document becomes a named passage. A model reads that text, not the page HTML.

### A cut that follows the headings

The document breaks on headings. Code, a table, a list, and a block stay whole. Each piece keeps the heading path and the line range it came from. A long section continues at the next paragraph, up to 2000 characters.

### A file record, offline

Each file yields a title, the first paragraph, the headings, the route folder, and tags split on commas. Topics come from the headings. None of this asks a provider.

### An index beside the site

Publishing writes only the site folder. The knowledge folder sits next to it and is left untouched at that step. Knowledge commands load from their own entry. The index file lands there, or in the folder you set.

### A summary of the document

Without a provider, the summary is the first paragraph. With a provider in the config, the summary streams as it is written.

### A summary of each section

The index stores the first paragraph under each heading. Section summaries print one paragraph per heading. With a provider, that paragraph is generated. The copy stored in the index stays the first paragraph.

### Outputs for integration

One command writes retrieval lines, a text for model tools, a package for an agent, the normalized Markdown, or the summaries. A retrieval line carries the file, the route, the heading, the text, the lines, and the vector when the piece has one.

### Search by words

A question ranks pieces by their text, with a score and up to three highlighted excerpts. You can cap the count, set a minimum score, limit the route, or match a file pattern.

### Vectors while indexing

OpenAI, Gemini, and Ollama fill vectors in batches of 64. The embedding model is fixed for OpenAI and Gemini. Ollama uses the same model it uses to complete. Anthropic does not produce a vector, so that field stays empty.

### Search by meaning

When the index holds a vector and the provider can embed the question, ranking mixes words and similarity at equal weight. Otherwise the ranking stays on the words.

### An answer that names its source

Without a provider, a question returns the file, the section heading, and the lines. With a provider, the generated answer may cite only pieces already in the index.

### A measure of retrieval

A file of questions, with the files and headings that should return, yields a hit rate and the average rank of the right result. The wording of a generated answer is not part of that score. The report is written next to the index.

## How it runs

Three moments, in the order someone uses them. Create the site, publish it, then open the knowledge index.

### Step 01 — Create and watch

Init creates the project folder, the config, and the first page. Install and start the server to open the site locally. Saving the Markdown reloads the page.

```
npx manodx init my-site
cd my-site
npm install
npm run dev
```

### Step 02 — Publish the site

The build writes the static site. Preview serves that folder. The knowledge folder is left as it is. A new page is a new file in the content folder.

```
npm run build
npm run preview

app/main.md          /
app/about.md         /about
app/docs/guide.md    /docs/guide
```

### Step 03 — Open the knowledge

Indexing reads the config in the current directory and writes the pieces. Asking, exporting, and evaluating use that index. A model key is used only when the config names a provider.

```
manodx ai index
manodx ai query "how does the session work?"
manodx ai export --format rag
manodx ai eval ./questions.json
```

## Who it is for

The same file serves someone reading the site and someone who needs a passage with its origin. The destination changes. The source does not.

### People who document

A folder of Markdown becomes the published site and the material search walks. There is no second draft written only for the model.

### People who connect an agent

Export hands over pieces with file, route, heading, and lines, a text for model tools, and a package meant for an agent.

### People who measure search

You can name the files and headings that should come back, then read the hit rate and the average rank. That scores retrieval, not the generated text.

### People who want the least on

Indexing, a summary from the first paragraph, export, word search, and evaluation all finish with no network. A model is an optional layer on top.

In practice, Markdown becomes a static site, a local index, a sourced search, a package for agents, or a retrieval score.

## Start

The next step is a folder and a Markdown file.

From an empty folder to an index, on the same files.

The site starts from one Markdown file. The knowledge index is a later step, written beside the published folder.

```
npx manodx init my-site
cd my-site
npm install
npm run dev
```

Once the content exists, indexing, asking, and exporting use that Markdown. Without a provider, the answer lists the origin. With a provider in the config, it can be generated and still cites only what is in the index.

```
manodx ai index
manodx ai query "how does the session work?"
manodx ai export --format rag
```
