---
'@kithtown/rules': minor
'kithtown': minor
---

`@kithtown/rules/pdf` (`kithtown/rules/pdf`) reads a PDF SRD for its layout: `readPdf` gives each page's lines with their boxes and their runs of one font, size, weight and slant, ligatures spelled out and broken words joined; `joinLines` and `runsMarkdown` turn a paragraph's runs into Markdown with bold and italic. Its PDF engine, `mupdf`, is an optional peer, loaded only by that subpath.

A web SRD's table nested in a cell now keeps its padded spans: `unspanTables` works innermost first, so rebuilding an outer row no longer drops the inner table's fix.
