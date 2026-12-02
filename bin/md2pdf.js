#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import taskLists from 'markdown-it-task-lists';
import footnote from 'markdown-it-footnote';
import { full as emoji } from 'markdown-it-emoji';
import githubAlerts from 'markdown-it-github-alerts';
import { slug } from 'github-slugger';
import hljs from 'highlight.js';
import puppeteer from 'puppeteer-core';

const require = createRequire(import.meta.url);

const USAGE = `Usage: md2pdf [input.md] [options]

Converts a GitHub README (or any GitHub-flavored markdown file) to a PDF
that looks like the rendered page on github.com.

  input.md              Markdown file to convert (default: README.md)

Options:
  -o, --output <file>   Output path (default: input name with .pdf)
  -f, --format <size>   Paper size: A4, Letter, Legal, ... (default: A4)
  -m, --margin <css>    Page margin, any CSS length (default: 15mm)
  -n, --page-numbers    Print "page / total" in the footer
  -h, --help            Show this help

Environment:
  CHROME_PATH           Chrome/Chromium binary to use instead of the
                        system Google Chrome
`;

// Layered on top of github-markdown-css to make the page print well.
const PRINT_CSS = `
  body { margin: 0; }
  .markdown-body { font-size: 13px; }
  /* Nothing scrolls on paper: wrap long code lines instead of clipping them. */
  .markdown-body pre, .markdown-body pre code { white-space: pre-wrap; word-break: break-word; }
  .markdown-body table { display: table; width: auto; max-width: 100%; }
  .markdown-body h1, .markdown-body h2, .markdown-body h3,
  .markdown-body h4, .markdown-body h5, .markdown-body h6 { break-after: avoid; }
  .markdown-body pre, .markdown-body tr, .markdown-body img,
  .markdown-body blockquote, .markdown-body .markdown-alert { break-inside: avoid; }
  .markdown-body img { max-width: 100%; }
  /* Collapsed sections would hide content permanently in a PDF. */
  .markdown-body details > summary { list-style: none; font-weight: 600; }
  .markdown-body details::details-content { display: block; content-visibility: visible; }
`;

function fail(message) {
  console.error(`md2pdf: ${message}`);
  process.exit(1);
}

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function createRenderer() {
  const md = new MarkdownIt({
    html: true, // READMEs lean on raw HTML: centered logos, <details>, <kbd>, ...
    linkify: true,
    highlight(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
      }
      return ''; // fall back to markdown-it's default escaping
    },
  });
  return md
    .use(anchor, { slugify: slug }) // GitHub-compatible ids so in-page links work
    .use(taskLists)
    .use(footnote)
    .use(emoji)
    .use(githubAlerts);
}

async function buildHtml(markdown, title) {
  const css = await Promise.all(
    [
      'github-markdown-css/github-markdown-light.css',
      'highlight.js/styles/github.css',
      'markdown-it-github-alerts/styles/github-colors-light.css',
      'markdown-it-github-alerts/styles/github-base.css',
    ].map((id) => readFile(require.resolve(id), 'utf8')),
  );
  const body = createRenderer().render(markdown);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${css.join('\n')}\n${PRINT_CSS}</style>
</head>
<body><article class="markdown-body">${body}</article></body>
</html>`;
}

async function launchBrowser() {
  const executablePath = process.env.CHROME_PATH;
  try {
    return await puppeteer.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  } catch (err) {
    fail(
      `could not start Chrome (${err.message}).\n` +
        'Install Google Chrome, or set CHROME_PATH to a Chrome/Chromium binary.',
    );
  }
}

async function renderPdf({ html, inputPath, outputPath, format, margin, pageNumbers }) {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    // README HTML is untrusted; GitHub strips scripts, we just never run them.
    await page.setJavaScriptEnabled(false);

    // Serve the generated HTML from a virtual file next to the README so that
    // relative image paths resolve exactly as they do on GitHub.
    const virtualUrl = pathToFileURL(
      path.join(path.dirname(inputPath), `.md2pdf-${process.pid}.html`),
    ).href;
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (request.url() === virtualUrl) {
        request.respond({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      } else {
        request.continue();
      }
    });

    try {
      await page.goto(virtualUrl, { waitUntil: 'networkidle0', timeout: 30_000 });
    } catch (err) {
      if (err.name !== 'TimeoutError') throw err;
      console.error('md2pdf: warning: some remote images did not finish loading');
    }

    const broken = await page.$$eval('img', (imgs) =>
      imgs.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
    );
    for (const src of broken) console.error(`md2pdf: warning: image failed to load: ${src}`);

    await page.pdf({
      path: outputPath,
      format,
      printBackground: true,
      margin: { top: margin, right: margin, bottom: margin, left: margin },
      displayHeaderFooter: pageNumbers,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;text-align:center;font:8px -apple-system,sans-serif;color:#59636e">' +
        '<span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    });
  } finally {
    await browser.close();
  }
}

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        output: { type: 'string', short: 'o' },
        format: { type: 'string', short: 'f', default: 'A4' },
        margin: { type: 'string', short: 'm', default: '15mm' },
        'page-numbers': { type: 'boolean', short: 'n', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (err) {
    fail(`${err.message}\n\n${USAGE}`);
  }
  const { values, positionals } = args;
  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }
  if (positionals.length > 1) fail(`expected one input file, got ${positionals.length}\n\n${USAGE}`);

  const inputPath = path.resolve(positionals[0] ?? 'README.md');
  const outputPath = path.resolve(
    values.output ?? path.format({ ...path.parse(inputPath), base: undefined, ext: '.pdf' }),
  );

  let markdown;
  try {
    markdown = await readFile(inputPath, 'utf8');
  } catch (err) {
    fail(`cannot read ${inputPath}: ${err.code ?? err.message}`);
  }

  const heading = markdown.match(/^#\s+(.+?)\s*#*\s*$/m);
  const title = heading ? heading[1] : path.basename(inputPath);

  const html = await buildHtml(markdown, title);
  await renderPdf({
    html,
    inputPath,
    outputPath,
    format: values.format,
    margin: values.margin,
    pageNumbers: values['page-numbers'],
  });
  console.log(path.relative(process.cwd(), outputPath) || outputPath);
}

main().catch((err) => fail(err.stack ?? String(err)));
