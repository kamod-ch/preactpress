---
title: Add a component
description: Shortest path from this starter to a custom component, and how to point it at an existing library.
---

# Add a component

1. Create `ui/YourComponent.tsx` and export the component.
2. Add an allowlisted demo in `ui/demos.ts` with trusted `exampleHtml`, the import text, and controls.
3. Add an entry to `design/exchange.json` using package name, export name, and qualified name.
4. Run `pnpm run build`.

A hand-written page at the same route wins. `components/badge.md` is the Badge page, so the generator does not replace it. An unknown id is shown on the [unknown example](/guide/unknown).

To migrate an existing library, keep its package and replace the demos and exchange entries with that package's exports. Do not point this starter at a checkout path. This template does not depend on `@kamod-ch/ui`.

The sibling `@kamod-ch/ui` package at version 2.2.0 exposes `./button` and `./theme.css`. Its peers are `preact`, optional `@kamod-ch/themes`, and optional `@preact/signals`. That package is not installed here, so there is no live Kamod UI example. The integration remains open.
