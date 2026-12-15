import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { encodeFrame, handleMessage, parseFrames, serveStdio } from "../src/index.js";

const index = {
  version: 1,
  pages: [
    {
      route: "/components/button",
      title: "Button",
      description: "A button",
      url: "https://example.com/components/button",
    },
  ],
  catalog: {
    version: 1,
    symbols: [
      {
        id: "typedoc#add",
        name: "add",
        packageName: "typedoc",
        signature: "add(a, b)",
        route: "/reference/add",
      },
    ],
    components: [
      {
        id: "ui#Button",
        name: "Button",
        packageName: "ui",
        version: "1.0.0",
        language: "typescript",
        route: "/components/button",
        importFrom: "@fixture/ui",
        props: [{ name: "variant", type: "string", required: false, defaultValue: "solid" }],
        examples: [{ id: "basic", source: "export const demo = true;" }],
      },
      {
        id: "other#Button",
        name: "Button",
        packageName: "other",
        props: [],
        examples: [],
      },
    ],
    tokens: [
      {
        id: "color.bg",
        mode: "light",
        value: "#ffffff",
        cssVariable: "--bg",
        componentId: "ui#Button",
      },
    ],
    ambiguousNames: ["Button"],
  },
};

async function client(root: string, indexPath: string, requests: unknown[]) {
  const input = new PassThrough();
  const output = new PassThrough();
  const done = serveStdio(indexPath, root, { input, output });
  for (const request of requests) input.write(encodeFrame(request));
  input.end();
  const chunks: Buffer[] = [];
  output.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  await done;
  output.end();
  return parseFrames(Buffer.concat(chunks).toString("utf8")).messages as Array<{
    id?: number;
    result?: { content?: Array<{ text: string }>; tools?: Array<{ name: string }> };
    error?: { message: string };
  }>;
}

function toolPayload(message: { result?: unknown } | undefined): {
  error?: string;
  results?: unknown[];
} {
  const result = message?.result as { content?: Array<{ text: string }> } | undefined;
  const text = result?.content?.[0]?.text;
  if (!text) throw new Error("tool response did not include text");
  return JSON.parse(text) as { error?: string; results?: unknown[] };
}

describe("plugin-mcp", () => {
  it("initializes, lists tools, and answers the five documentation calls", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-mcp-"));
    try {
      const indexPath = path.join(root, "dist", "api", "context.json");
      await fs.mkdir(path.dirname(indexPath), { recursive: true });
      await fs.writeFile(indexPath, JSON.stringify(index), "utf8");
      const messages = await client(root, indexPath, [
        { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "search_documentation", arguments: { query: "button", limit: 10 } },
        },
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "get_component", arguments: { name: "Button", package: "ui" } },
        },
        {
          jsonrpc: "2.0",
          id: 5,
          method: "tools/call",
          params: { name: "get_component_props", arguments: { id: "ui#Button" } },
        },
        {
          jsonrpc: "2.0",
          id: 6,
          method: "tools/call",
          params: { name: "get_examples", arguments: { name: "Button", package: "ui" } },
        },
        {
          jsonrpc: "2.0",
          id: 7,
          method: "tools/call",
          params: { name: "get_design_tokens", arguments: { mode: "light", limit: 1 } },
        },
      ]);
      expect(messages.map((message) => message.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(messages[1]?.result?.tools?.map((tool) => tool.name)).toEqual([
        "search_documentation",
        "get_component",
        "get_component_props",
        "get_examples",
        "get_design_tokens",
      ]);
      expect(JSON.parse(messages[3]?.result?.content?.[0]?.text ?? "{}")).toMatchObject({
        ok: true,
        id: "ui#Button",
      });
      expect(JSON.parse(messages[4]?.result?.content?.[0]?.text ?? "{}").props[0].name).toBe(
        "variant",
      );
      expect(JSON.parse(messages[5]?.result?.content?.[0]?.text ?? "{}").examples[0].id).toBe(
        "basic",
      );
      expect(JSON.parse(messages[6]?.result?.content?.[0]?.text ?? "{}").tokens[0].value).toBe(
        "#ffffff",
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("reports unknown ids, a missing index, an invalid schema, a limit, and ambiguity", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-mcp-"));
    try {
      const missing = await handleMessage(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_component", arguments: { name: "Button" } },
        },
        path.join(root, "missing.json"),
        root,
      );
      expect(toolPayload(missing).error).toContain("missing");

      const indexPath = path.join(root, "context.json");
      await fs.writeFile(indexPath, JSON.stringify({ version: 2, pages: [] }), "utf8");
      const invalid = await handleMessage(
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "search_documentation", arguments: { query: "a" } },
        },
        indexPath,
        root,
      );
      expect(toolPayload(invalid).error).toContain("schema");

      await fs.writeFile(indexPath, JSON.stringify(index), "utf8");
      const unknown = await handleMessage(
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_component", arguments: { name: "Missing" } },
        },
        indexPath,
        root,
      );
      expect(toolPayload(unknown).error).toContain("No component");
      const ambiguous = await handleMessage(
        {
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "get_component", arguments: { name: "Button" } },
        },
        indexPath,
        root,
      );
      const ambiguousText = toolPayload(ambiguous).error ?? "";
      expect(ambiguousText).toContain("ui#Button");
      expect(ambiguousText).toContain("other#Button");
      const limited = await handleMessage(
        {
          jsonrpc: "2.0",
          id: 5,
          method: "tools/call",
          params: { name: "search_documentation", arguments: { query: "", limit: 1 } },
        },
        indexPath,
        root,
      );
      expect(toolPayload(limited).results).toHaveLength(1);
      const initialize = await handleMessage(
        { jsonrpc: "2.0", id: 6, method: "initialize", params: {} },
        path.join(root, "absent.json"),
        root,
      );
      expect(initialize?.result).toMatchObject({ protocolVersion: "2024-11-05" });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
