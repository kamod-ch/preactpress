# @preactpress/plugin-pdf

Print one page or a handbook in the order you pass. Sidebar order is the caller's route list. Drafts and unreleased pages are omitted. The print HTML has a table of contents, in-page anchors, page numbers, and static text in place of interactive examples. Code and tables avoid splitting. Version and language are separate output paths under `print/`.

A normal build writes that HTML and does not launch a browser. Set `pdf: true` only when Playwright Chromium is installed locally; otherwise the plugin tells you what is missing. `@kamod/pdf` was reviewed and does not cover this layout: it is a business-document renderer, not a documentation handbook with sidebar order, code fences, and doc anchors.

Limits: remote images are not downloaded, page breaks follow the browser, and MDX components that are not plain HTML are omitted from the print body.
