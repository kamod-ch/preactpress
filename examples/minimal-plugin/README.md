# Minimal plugin starter

This example imports only `@kamod-ch/preactpress/config`. It does not import files from `src/`.

`api` is `PLUGIN_API_VERSION` (`1`). PreactPress 3.x also accepts plugins that omit `api`.

```ts
import type { PreactPressPlugin } from "@kamod-ch/preactpress/config";

export function helloPlugin(): PreactPressPlugin {
  return { name: "example-hello", api: 1 };
}
```

Typecheck it against the built package from the repository root:

```bash
pnpm run build
pnpm exec vitest run tests/pluginContract.test.ts
```
