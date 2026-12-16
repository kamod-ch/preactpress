# @preactpress/plugin-api-diff

Compare two local versioned manifests. The package does not read the network and does not change versions.

`compareManifests` covers TypeScript and component exports: removed exports, newly required props, new optional fields, default changes, deprecations, and docs-only description edits. Union changes and possible renames are `needs-review` because the types are not executed. Re-exports with the same target are ignored. Two exports with the same name are a name collision.

`compareOpenApi` is a separate adapter for removed operations and new required parameters.

`failOnBreaking` returns 1 only for confirmed breaks. Docs-only and needs-review changes stay at 0. `attachToChangelog` appends a Markdown table and leaves the version text alone.

Limits: string types are not type-checked, inheritance is not resolved, and a rename is only suggested when exactly one export disappears and one appears.
