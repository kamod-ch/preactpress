# @preactpress/plugin-mcp

Optional local [MCP](https://modelcontextprotocol.io) server for a PreactPress documentation index.

The server speaks MCP revision `2024-11-05` with `Content-Length` framing on stdio. It does not use `@modelcontextprotocol/sdk`. Logs stay on stderr. stdout is reserved for protocol messages.

It reads one index, by default `dist/api/context.json`, and only the relative catalog files that index already names. It does not write files, accept arbitrary paths, run shell commands, or open a network connection.

## Tools

- `search_documentation`
- `get_component`
- `get_component_props`
- `get_examples`
- `get_design_tokens`

`limit` defaults to 10 and is capped at 50. A component name that exists in more than one package returns the matching ids instead of choosing one. A missing index or an unsupported schema is reported by the tool call. `initialize` still succeeds when the index is absent.

## Install

This package is not required by PreactPress itself.

```bash
pnpm add -D @preactpress/plugin-mcp
```

Run it from the documentation project:

```bash
pnpm exec preactpress mcp --index dist/api/context.json
```

## Cursor

Add this to a project-local `.cursor/mcp.json`. Do not put it in a personal Cursor directory from this package.

```json
{
  "mcpServers": {
    "preactpress": {
      "command": "pnpm",
      "args": ["exec", "preactpress", "mcp", "--index", "dist/api/context.json"]
    }
  }
}
```
