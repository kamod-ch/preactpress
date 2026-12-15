# @preactpress/plugin-component-explorer

Static component explorer for PreactPress. Extraction stays in the component exchange document. This package only renders an allowlisted demo and its controls.

Import `@preactpress/plugin-component-explorer/style.css` through the client module. The client calls `enhanceContent`, which loads `island.js` only when the page contains `[data-pp-explorer]`.

## MDX

```md
<ComponentExplorer component="Button" />
```

Register the id in `demos`. `importSource` is shown as text. `exampleHtml` is trusted site HTML, not code taken from the reader. Controls cover booleans, string unions, numbers, text, and slots. Omitted props, `false`, and `""` stay distinct. Complex types, events, and render callbacks stay in the documented source.

Copy, reset, and the playground textarea share one control state. Editing that textarea does not change the controls. The existing playground iframe is unchanged; "Send to playground" writes the generated TSX into the handoff field.

Set `generateRoutes: false` to skip generated pages. Otherwise the plugin writes one overview and one route per exchange entry under `.preactpress/generated/components`, then adds them with `extendRoutes`. A page that already exists keeps its route.

Search tags use `Component.prop`, `slot:name`, and `variant:name`. Heading ids are `prop-<name>` when that id is free on the page. Table ids are prefixed with the component id so two tables do not share an id.

## Themes

Pass `designManifest` to show token name, alias chain, CSS variable, resolved value, and source. Light and dark preview variables are set on the explorer stage, not on the documentation page. Missing accessibility notes stay missing. Contrast is measured only for 6-digit hex colors and is not a WCAG certification.
