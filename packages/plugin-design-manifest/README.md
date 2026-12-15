# @preactpress/plugin-design-manifest

Optional adapter from design-token files onto the component exchange document in `@preactpress/plugin-component-reference/exchange`. PreactPress core builds and serves sites without this package.

## Source fields

| Field        | Meaning                                                                      |
| ------------ | ---------------------------------------------------------------------------- |
| `id`         | Original token or component id. Adapters do not rename it.                   |
| `source`     | File or document that declared the value.                                    |
| `mode`       | Theme mode, such as `light` or `dark`.                                       |
| `value`      | Literal or `{alias}` reference.                                              |
| `extensions` | JSON primitives with a dotted key, kept after validation.                    |
| `a11y`       | Keyboard, ARIA, focus, and slot notes copied only when the file states them. |

A token or component name is not evidence that a control is accessible. Missing `a11y` is reported as missing data.

## Priority

1. An explicit component hint in the design manifest.
2. Alias resolution for the requested mode, then a token with no mode.
3. Extracted component metadata when the design file has no matching id.

Cycles stop and are marked `cycle: true`. Unknown token ids are marked `missing: true`. A `version` other than `1` throws `DesignManifestVersionError`. Omit `manifest` or point it at a missing file to skip the adapter.

## Local config

```ts
import { designManifestPlugin } from "@preactpress/plugin-design-manifest";

export default defineConfig({
  plugins: [designManifestPlugin({ manifest: "design/tokens.json" })],
});
```

## Button example

For the synthetic Kamod-shaped fixture, `button.background` in light mode resolves to `#ffffff` through `color.background`, with CSS variable `--button-background` and source `components/kamod.json`. The same id in dark mode resolves to `#111111`. `button.missing` stays missing. Input has no `a11y` object, so its accessibility data is marked missing.
