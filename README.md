# md2pdf

Turns a GitHub README into a PDF that looks like it does on github.com.

I needed to hand in READMEs as PDFs and everything I tried either mangled the tables or made it look like a Word doc, so this just renders the markdown with GitHub's stylesheet and has Chrome print it.

## Setup

You need Node 20 or newer and Google Chrome installed. It drives your existing Chrome in headless mode, so there's no separate browser download.

```sh
npm install
npm link
```

`npm link` is only there so you can type `md2pdf` from anywhere. Skip it and run `node bin/md2pdf.js` if you'd rather not.

## Usage

```sh
md2pdf
```

With no arguments it looks for `README.md` in the current directory and writes `README.pdf` beside it. Point it at another file and the PDF lands next to that file instead:

```sh
md2pdf docs/GUIDE.md
md2pdf README.md -o out.pdf --format Letter --page-numbers
```

Flags:

| Flag | Default | What it does |
| --- | --- | --- |
| `-o, --output <file>` | same name, `.pdf` | where to write the PDF |
| `-f, --format <size>` | `A4` | paper size, e.g. `Letter` or `Legal` |
| `-m, --margin <css>` | `15mm` | page margin, any CSS length works |
| `-n, --page-numbers` | off | adds `page / total` to the footer |

If Chrome lives somewhere unusual, or you want Chromium, set `CHROME_PATH` to the binary.

## What works

Pretty much everything I've run into in a normal README: tables, task lists, footnotes, strikethrough, bare URLs turning into links, `:emoji:` shortcodes, and the `> [!NOTE]` / `> [!WARNING]` callouts. Code blocks get GitHub's light theme highlighting. Long lines wrap rather than run off the page, since you can't scroll a PDF.

Inline HTML is passed through, so centered logos and `<kbd>` come out fine. `<details>` blocks are printed open, otherwise whatever's inside would be gone for good.

Images load whether they're relative paths or remote URLs. If one is missing you get a warning and the PDF is still written. Links to headings within the document stay clickable.

## What doesn't

- Mermaid diagrams and math show up as plain code blocks.
- Light theme only.
- Any `<script>` in the markdown is ignored. GitHub strips those too.

## Testing

```sh
npm test
```

That converts `test/fixture.md`, which has one of everything in it. There are no assertions, so open `test/fixture.pdf` and look.
