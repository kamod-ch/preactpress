import fs from "node:fs/promises";
import path from "node:path";
import type { Readable, Writable } from "node:stream";
import { encodeFrame, MCP_PROTOCOL_VERSION, parseFrames, type JsonRpcRequest } from "./protocol.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

interface CatalogProp {
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  description?: string;
  deprecated?: boolean;
}

interface CatalogExample {
  id: string;
  title?: string;
  source: string;
}

interface CatalogComponent {
  id: string;
  name: string;
  packageName?: string;
  version?: string;
  language?: string;
  route?: string;
  importFrom?: string;
  props: CatalogProp[];
  examples: CatalogExample[];
}

interface CatalogSymbol {
  id: string;
  name: string;
  packageName?: string;
  version?: string;
  language?: string;
  route?: string;
  signature?: string;
}

interface CatalogToken {
  id: string;
  componentId?: string;
  mode?: string;
  value?: string;
  cssVariable?: string;
}

interface ContextDocument {
  version?: number;
  pages?: Array<{
    route: string;
    title?: string;
    description?: string;
    url?: string;
    markdownUrl?: string;
  }>;
  catalog?: {
    version?: number;
    components?: CatalogComponent[];
    symbols?: CatalogSymbol[];
    tokens?: CatalogToken[];
    ambiguousNames?: string[];
  };
}

export interface McpCallResult {
  messages: unknown[];
}

const TOOLS = [
  "search_documentation",
  "get_component",
  "get_component_props",
  "get_examples",
  "get_design_tokens",
] as const;

export async function runPluginCommand(argv: {
  index?: string;
  _: Array<string | number>;
}): Promise<number> {
  const indexPath = path.resolve(
    argv.index ? String(argv.index) : path.join(process.cwd(), "dist", "api", "context.json"),
  );
  const root = path.dirname(path.dirname(indexPath));
  await serveStdio(indexPath, root, { input: process.stdin, output: process.stdout });
  return 0;
}

export async function serveStdio(
  indexPath: string,
  root: string,
  streams: { input: Readable; output: Writable },
): Promise<void> {
  const input = streams.input;
  const output = streams.output;
  let pending = "";
  let pendingWork = Promise.resolve();
  input.setEncoding?.("utf8");
  input.on("data", (chunk: string | Buffer) => {
    pending += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    const parsed = parseFrames(pending);
    pending = parsed.rest;
    for (const message of parsed.messages) {
      pendingWork = pendingWork.then(async () => {
        const response = await handleMessage(message, indexPath, root);
        if (response) output.write(encodeFrame(response));
      });
    }
  });
  await new Promise<void>((resolve) => {
    input.on("end", () => resolve());
  });
  await pendingWork;
}

export async function handleMessage(
  message: unknown,
  indexPath: string,
  root: string,
): Promise<Record<string, unknown> | undefined> {
  const request = message as JsonRpcRequest;
  if (!request || request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return rpcError(null, -32600, "Invalid request");
  }
  if (request.method === "notifications/initialized" || request.method.startsWith("notifications/"))
    return undefined;
  if (request.id === undefined) return undefined;
  try {
    if (request.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "preactpress", version: "0.1.0" },
        },
      };
    }
    if (request.method === "tools/list") {
      return { jsonrpc: "2.0", id: request.id, result: { tools: toolDefinitions() } };
    }
    if (request.method === "tools/call") {
      const params = request.params ?? {};
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const payload = await callTool(name, args, indexPath, root);
      return {
        jsonrpc: "2.0",
        id: request.id,
        result: {
          content: [{ type: "text", text: JSON.stringify(payload) }],
          isError: payload.ok === false,
        },
      };
    }
    return rpcError(request.id, -32601, `Unknown method ${request.method}`);
  } catch (error) {
    return rpcError(request.id, -32603, error instanceof Error ? error.message : String(error));
  }
}

async function callTool(
  name: string,
  args: Record<string, unknown>,
  indexPath: string,
  root: string,
): Promise<Record<string, unknown>> {
  if (Object.keys(args).some((key) => key === "path" || key === "file" || key === "command")) {
    return {
      ok: false,
      error: "This server does not accept file paths, shell commands, or network targets.",
    };
  }
  const loaded = await loadIndex(indexPath, root);
  if (!loaded.ok) return loaded;
  const limit = clampLimit(args.limit);
  if (name === "search_documentation")
    return search(loaded.document, String(args.query ?? ""), limit, args);
  if (name === "get_component") return oneComponent(loaded.document, args);
  if (name === "get_component_props") {
    const found = oneComponent(loaded.document, args);
    if (found.ok === false) return found;
    return { ok: true, id: found.id, props: found.props };
  }
  if (name === "get_examples") {
    const found = oneComponent(loaded.document, args);
    if (found.ok === false) return found;
    return { ok: true, id: found.id, examples: (found.examples as unknown[]).slice(0, limit) };
  }
  if (name === "get_design_tokens") return tokens(loaded.document, args, limit);
  return { ok: false, error: `Unknown tool ${name}` };
}

async function loadIndex(
  indexPath: string,
  root: string,
): Promise<{ ok: true; document: ContextDocument } | { ok: false; error: string }> {
  const resolved = path.resolve(indexPath);
  const rootResolved = path.resolve(root);
  if (resolved !== rootResolved && !resolved.startsWith(`${rootResolved}${path.sep}`)) {
    return { ok: false, error: "The documentation index must stay inside the project root." };
  }
  let raw: string;
  try {
    raw = await fs.readFile(resolved, "utf8");
  } catch {
    return { ok: false, error: "Documentation index is missing." };
  }
  let document: ContextDocument;
  try {
    document = JSON.parse(raw) as ContextDocument;
  } catch {
    return { ok: false, error: "Documentation index is not valid JSON." };
  }
  if (
    document.version !== 1 ||
    (document.catalog?.version !== undefined && document.catalog.version !== 1)
  ) {
    return { ok: false, error: "Documentation index schema is not supported." };
  }
  return { ok: true, document };
}

function search(
  document: ContextDocument,
  query: string,
  limit: number,
  args: Record<string, unknown>,
) {
  const needle = query.toLowerCase();
  const pages = (document.pages ?? []).filter((page) => {
    const haystack = `${page.title ?? ""} ${page.description ?? ""} ${page.route}`.toLowerCase();
    return needle.length === 0 || haystack.includes(needle);
  });
  const components = filterLanguage(document.catalog?.components ?? [], args).filter((item) =>
    `${item.name} ${item.id}`.toLowerCase().includes(needle),
  );
  return {
    ok: true,
    results: [
      ...pages.map((page) => ({
        kind: "page",
        id: page.route,
        title: page.title,
        url: page.url ?? page.route,
      })),
      ...components.map((item) => ({
        kind: "component",
        id: item.id,
        title: item.name,
        url: item.route,
      })),
    ].slice(0, limit),
  };
}

function oneComponent(
  document: ContextDocument,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const name = String(args.name ?? args.id ?? "");
  const packageName = args.package === undefined ? undefined : String(args.package);
  const matches = filterLanguage(document.catalog?.components ?? [], args).filter(
    (item) => item.name === name || item.id === name,
  );
  const filtered = packageName
    ? matches.filter((item) => item.packageName === packageName)
    : matches;
  if (filtered.length === 0) return { ok: false, error: `No component matches ${name}.` };
  if (filtered.length > 1) {
    return {
      ok: false,
      error: `Ambiguous component ${name}: ${filtered.map((item) => item.id).join(", ")}`,
    };
  }
  const item = filtered[0]!;
  return {
    ok: true,
    id: item.id,
    name: item.name,
    packageName: item.packageName,
    version: item.version,
    language: item.language,
    route: item.route,
    importFrom: item.importFrom,
    props: item.props,
    examples: item.examples,
    source: item.route,
  };
}

function tokens(document: ContextDocument, args: Record<string, unknown>, limit: number) {
  const mode = args.mode === undefined ? undefined : String(args.mode);
  const componentId = args.componentId === undefined ? undefined : String(args.componentId);
  const found = (document.catalog?.tokens ?? []).filter((token) => {
    if (mode && token.mode !== mode) return false;
    if (componentId && token.componentId !== componentId) return false;
    return true;
  });
  return { ok: true, tokens: found.slice(0, limit) };
}

function filterLanguage<T extends { language?: string; version?: string }>(
  items: T[],
  args: Record<string, unknown>,
): T[] {
  return items.filter((item) => {
    if (args.language !== undefined && item.language !== String(args.language)) return false;
    if (args.version !== undefined && item.version !== String(args.version)) return false;
    return true;
  });
}

function clampLimit(value: unknown): number {
  const parsed = value === undefined ? DEFAULT_LIMIT : Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(Math.floor(parsed), MAX_LIMIT);
}

function toolDefinitions() {
  return TOOLS.map((name) => ({
    name,
    description: `${name} reads the local PreactPress documentation index.`,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string" },
        name: { type: "string" },
        id: { type: "string" },
        package: { type: "string" },
        language: { type: "string" },
        version: { type: "string" },
        mode: { type: "string" },
        componentId: { type: "string" },
        limit: { type: "number" },
      },
    },
  }));
}

function rpcError(id: number | string | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

export { encodeFrame, parseFrames, MCP_PROTOCOL_VERSION };
