<p align="center"><img src="assets/logo.svg" width="96" alt="logo"></p>

<h1 align="center">Fixture Project</h1>

[![build](https://img.shields.io/badge/build-passing-brightgreen)](#install) :rocket: Jump to [the table](#a-table) or [Install](#install).

## Install

```js
import { render } from 'fixture';
const veryLongLine = render({ input: 'README.md', output: 'README.pdf', format: 'A4', margin: '15mm', pageNumbers: true, extra: 'this line should wrap' });
```

```sh
npm install fixture
```

Press <kbd>Ctrl</kbd>+<kbd>C</kbd>, use `inline code`, ~~strikethrough~~, and https://example.com autolinks.[^1]

- [x] done item
- [ ] open item
  - nested bullet

> [!WARNING]
> This is a GitHub alert.

> [!TIP]
> And a tip.

> plain blockquote

<details><summary>Collapsed section</summary>

Hidden content that must appear in the PDF.

</details>

<script>document.body.innerHTML = 'SCRIPT RAN';</script>

## A table

| Name | Type | Description |
| :-- | :-: | --: |
| `alpha` | string | first |
| `beta` | number | second |

![missing](assets/nope.png)

[^1]: A footnote.
