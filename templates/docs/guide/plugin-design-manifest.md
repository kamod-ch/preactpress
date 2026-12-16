---
title: Design manifest
description: Optional design-token adapter for component metadata.
---

# Design manifest

`@preactpress/plugin-design-manifest` is optional. Core sites build without it.

Point `manifest` at a version 1 JSON file. Token `id` values stay as declared. `source` names the file, `mode` selects light or dark, and `{alias}` values resolve until a literal or a cycle. Extensions are kept only when the key is dotted and the value is a string, number, or boolean. Accessibility notes are copied only from an explicit `a11y` object.

```ts
import { designManifestPlugin } from "@preactpress/plugin-design-manifest";

export default defineConfig({
  plugins: [designManifestPlugin({ manifest: "design/tokens.json" })],
});
```

For the synthetic Button fixture, `button.background` resolves to `#ffffff` in light mode and `#111111` in dark mode. The CSS variable is `--button-background`. A missing token stays missing. A missing optional file does not fail the build.

## Expected output

A version 1 manifest contributes token ids to the component exchange document. The Button fixture above is the checked example: light `#ffffff`, dark `#111111`, variable `--button-background`.

## Limits

The plugin does not publish a token website by itself. Pair it with the [component explorer](/guide/plugin-component-explorer) when a page should show the values. It does not certify contrast.
