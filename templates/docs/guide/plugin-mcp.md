---
title: MCP plugin
description: Local MCP server for a built PreactPress documentation index.
---

# MCP plugin

`@preactpress/plugin-mcp` is optional. A site builds and serves without it.

## Problem

An editor that speaks MCP needs a local tool for the documentation you already built: search, one component, its props, examples, and design tokens. The server must not browse the filesystem, run a shell, or open a network connection.

## Example

Build the site so `dist/api/context.json` exists, then start the server from that project:

```bash
pnpm add -D @preactpress/plugin-mcp
pnpm exec preactpress mcp --index dist/api/context.json
```

The package README shows a project-local `.cursor/mcp.json` that launches the same command. The server speaks MCP revision `2024-11-05` with `Content-Length` framing on stdio. It does not use `@modelcontextprotocol/sdk`.

## Expected output

The process speaks the protocol on stdout and writes logs on stderr. The tools are `search_documentation`, `get_component`, `get_component_props`, `get_examples`, and `get_design_tokens`. `limit` defaults to 10 and is capped at 50. A component name that exists in more than one package returns the matching ids. A missing index is reported by the tool call. `initialize` still succeeds when the index is absent.

## Limits

The server reads one index and only the relative catalog files that index already names. It does not write files. It is not a hosted API. Core does not start it during `preactpress build`.

## Related

- [AI-ready documentation](/guide/ai-coding-tools) for `llms.txt` and `api/context.json`
- [Plugin API](/guide/plugin-api)
