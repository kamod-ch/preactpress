# @preactpress/plugin-og-image

Deterministic 1200×630 PNG cards for the page title, project name, subtitle, and version. The encoder uses `node:zlib` and a small stroke font that covers Latin letters, digits, and äöüÄÖÜß. There is no native dependency.

A page that already sets `image` keeps that image. Generated files use stable paths such as `og/de/guide/start.png` and are claimed so removed routes do not leave orphan files. The `og:image` URL is absolute and includes the site base once. A missing logo file is skipped. The same input bytes are reused instead of being rewritten.

The font is a diagram, not a brand typeface. Long titles wrap. The card does not fetch remote images.
