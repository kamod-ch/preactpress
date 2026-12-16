---
title: Component explorer
description: Static component preview, controls, and generated component routes.
---

# Component explorer

`@preactpress/plugin-component-explorer` renders an allowlisted demo. The client stylesheet is part of the site CSS. The interactive island loads only when a page contains `[data-pp-explorer]`.

```md
<ComponentExplorer component="Button" />
```

```ts
import { componentExplorerPlugin } from "@preactpress/plugin-component-explorer";

export default defineConfig({
  plugins: [
    componentExplorerPlugin({
      exchangeFile: "design/exchange.json",
      designManifest: "design/tokens.json",
      demos: [],
    }),
  ],
});
```

Controls cover booleans, unions, numbers, text, and slots. Omitted props, `false`, and empty strings stay distinct. Generated TSX can be copied, reset, and sent to the playground handoff. Editing that handoff does not change the controls.

Generated routes live under `/components/<export>`. A hand-written page at the same route wins. Prop search uses tags such as `Button.variant` and heading ids such as `prop-variant`. Table row ids are prefixed so two tables on one page do not share an id.

Theme switches set variables on the explorer stage. They do not change the documentation page theme. Contrast is reported only for 6-digit hex colors and is not a WCAG certification.

The `component-library` starter is a working example. `@kamod-ch/ui` is not installed by that starter.

## Limits

The explorer renders an allowlisted demo, controls, and generated routes. It does not run Storybook interaction tests, stories files, or the Storybook addon ecosystem. Use it when the documentation site should show the component. Use Storybook when you need that tool's own runner.
