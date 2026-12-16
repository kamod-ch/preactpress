---
title: Plugin API
description: Public plugin hooks, dev/build/check matrix, and the 3.x compatibility contract.
---

# Plugin API

Plugins are plain objects. Import the type from `@kamod-ch/preactpress/config` or `@kamod-ch/preactpress/plugin-testkit`. Do not import files under `src/`.

The 3.x core accepts API `1`. Leave `api` unset, or set `api: 1`. Any other number stops config load with `PluginError` and the text `incompatible plugin API`.

A typed starter lives in `examples/minimal-plugin`.

## Hook matrix

Order inside one phase is `enforce: "pre"`, then plugins with no `enforce` sorted by `name`, then `enforce: "post"`. Each hook runs once per build. Calling build again in the same process runs the hooks once more. Two project roots do not share `context.root`.

Returning `undefined` from `config`, `extendRoutes`, `transformMarkdown`, `transformFence`, `transformPageData`, `renderAiComponent`, or `collectAiCatalog` keeps the previous value. `configResolved`, `buildStart`, and `buildEnd` ignore their return value. A thrown error becomes `PluginError` with the plugin name, the hook name, and the original message. Async rejections are wrapped the same way.

| Hook                    | Dev | Build | Check | Returns     | Notes                                                                                   |
| ----------------------- | --- | ----- | ----- | ----------- | --------------------------------------------------------------------------------------- |
| `config`                | yes | yes   | yes   | replacement | May return a partial user config. Undefined keeps the previous config.                  |
| `configResolved`        | yes | yes   | yes   | void        | Return value is ignored.                                                                |
| `extendRoutes`          | yes | yes   | yes   | replacement | Undefined keeps the previous route list.                                                |
| `buildStart`            | no  | yes   | no    | void        | Production build only.                                                                  |
| `transformMarkdown`     | yes | yes   | no    | replacement | Undefined keeps the previous markdown source.                                           |
| `transformFence`        | yes | yes   | no    | replacement | Undefined defers to the next plugin or Shiki.                                           |
| `transformPageData`     | yes | yes   | no    | replacement | Runs once per page after markdown hydration.                                            |
| `extendHead`            | yes | yes   | no    | list        | `pageHtml` currently labels the context command as build during dev SSR as well.        |
| `renderAiComponent`     | no  | yes   | no    | replacement | Only while AI markdown export walks MDX. Undefined falls through.                       |
| `collectAiCatalog`      | no  | yes   | no    | replacement | Only when `api/context.json` is written.                                                |
| `buildEnd`              | no  | yes   | no    | void        | Production build only. Legacy config `buildEnd` is wrapped as a post plugin.            |
| `client.enhanceContent` | yes | yes   | no    | void        | Browser only, after hydration and client navigation. SSR receives an empty client list. |

`check` resolves config, so `config` and `configResolved` run, then `extendRoutes`. It does not render HTML.

## Client code

Set `client` to a package subpath or absolute file URL. The server bundles that module into `virtual:preactpress-client-plugins`. The module may export `enhanceContent()`. The dev server and the production client both call it after the page content updates. The server render does not load the client module.

## Compatibility

| Package                                          | API | Status                                        |
| ------------------------------------------------ | --- | --------------------------------------------- |
| `@kamod-ch/preactpress`                          | 1   | This core                                     |
| `@preactpress/plugin-mermaid`                    | 1   | Official, omit or set `api: 1`                |
| `@preactpress/plugin-playground`                 | 1   | Official                                      |
| `@preactpress/plugin-typedoc`                    | 1   | Official                                      |
| `@preactpress/plugin-openapi`                    | 1   | Official                                      |
| `@preactpress/plugin-changelog`                  | 1   | Official                                      |
| `@preactpress/plugin-component-reference`        | 1   | Official                                      |
| Later `@preactpress/plugin-*` workspace packages | 1   | Same contract. They are not required by core. |

Plugins that omit `api` stay valid for the whole 3.x line. Option changes are invisible to incremental builds unless the plugin sets `cacheKey` or changes `name`.

## v4 migration (not active)

No v4 break is scheduled in this release. The candidate, if a later major removes the legacy user-config hooks `transformHead`, `transformPageData`, and `buildEnd`, is:

1. A 3.x minor keeps those hooks working and documents this page as the transition note.
2. Plugin objects with `api: 1` keep the hook table above through that minor.
3. Only a later major would reject `api: 1` or drop the legacy hooks. This core still accepts `api: 1` and still runs the legacy hooks.

Do not set `api` to a future number to opt into that major. The loader rejects it today so an incompatible package fails with a readable `PluginError` instead of a partial build.

## Errors

```text
preactpress plugin "future-plugin": incompatible plugin API 9. This core accepts API 1 (PreactPress 3.x).
```

Duplicate `name` values fail the same way. An empty `name` fails before any hook runs.
