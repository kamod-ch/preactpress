# Component library starter

A small Preact UI kit with Button, Input, Badge, Card, and Dialog. Props, controls, token preview, search, and direct prop links come from the component explorer and design-manifest plugins. The kit source lives in this template. It does not import Kamod UI.

```bash
pnpm dlx @kamod-ch/preactpress init my-ui --template component-library
cd my-ui
pnpm install
pnpm run dev
```

## Add a component

1. Add `ui/YourComponent.tsx`.
2. Register a demo in `ui/demos.ts`. The demo's `exampleHtml` is trusted HTML. The import path is displayed, not evaluated.
3. Add the component to `design/exchange.json`.
4. Run `pnpm run check` and `pnpm run build`.

## Migrate an existing library

Keep the library package. Replace the demos and the exchange document with that package's public exports, and point `importSource` at the installed package. Leave generated routes alone when you already have a page at the same URL; the existing page wins.

## Kamod UI

`@kamod-ch/ui@2.2.0` in the sibling Kamod UI checkout exports `./button` and `./theme.css`. Peers are `preact@^11.3.0`, optional `@kamod-ch/themes@^0.2.2`, and optional `@preact/signals@^2.11.4`. This starter does not install that package, and this repository does not ship a rendered Kamod Button. The Kamod UI example remains open.
