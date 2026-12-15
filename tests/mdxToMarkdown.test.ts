import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { serializablePageForClient } from "../src/shared/aiMarkdown.js";
import { mdxSourceToMarkdown } from "../src/node/mdxToMarkdown.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("mdxSourceToMarkdown", () => {
  it("converts the interactive MDX page without running the component", async () => {
    const source = await fs.readFile(path.join(root, "templates/docs/interactive.mdx"), "utf8");
    const markdown = await mdxSourceToMarkdown(source);
    expect(markdown).toContain("## Preact component");
    expect(markdown).toContain(
      "![Sample photo from Lorem Picsum](https://picsum.photos/id/10/800/450)",
    );
    expect(markdown).toContain("https://www.youtube.com/embed/aqz-KE-bpKQ");
    expect(markdown).not.toContain("import Counter");
    expect(markdown).not.toContain("function Counter");
    expect(markdown).not.toMatch(/^# Interactive MDX/m);
    expect(markdown.length).toBeGreaterThan(0);
    expect(Buffer.byteLength(markdown)).toBeLessThan(1_500_000);
  });

  it("keeps static playground examples and skips dynamic ones", async () => {
    const source = await fs.readFile(
      path.join(root, "templates/docs/examples/playground.mdx"),
      "utf8",
    );
    const markdown = await mdxSourceToMarkdown(source);
    expect(markdown.startsWith("# Live Preact Playground")).toBe(true);
    expect(markdown).toContain("```tsx");
    expect(markdown).toContain("useState");
    expect(markdown).toContain("Playground example is missing.");
    expect(markdown).not.toContain("import { Playground }");
    expect(markdown.match(/^# /gm)?.length).toBe(1);
    expect(Buffer.byteLength(markdown)).toBeLessThan(1_500_000);
  });

  it("keeps nested text, drops expressions, and quotes nothing secret", async () => {
    const markdown = await mdxSourceToMarkdown(`---
title: "Quotes: \\"kept\\""
secret: sk-live
---

# Already titled

<Card>
  <Button>Save</Button>
</Card>

{1 + 1}

<Playground />

[skip](javascript:alert(1))
[label]()
`);
    expect(markdown).toContain("Save");
    expect(markdown).toContain("Expression omitted.");
    expect(markdown).not.toContain("2");
    expect(markdown).toContain("Playground example is missing.");
    expect(markdown).not.toContain("sk-live");
    expect(markdown).not.toContain("javascript:");
    expect(markdown).toContain("skip");
    expect(markdown).toContain("label");
    expect(markdown).not.toContain("]()");
  });

  it("leaves markdown off the client payload when copy is disabled", () => {
    const page = {
      kind: "mdx" as const,
      title: "Demo",
      description: "Demo",
      markdown: "secret body that must stay out of the client payload",
      meta: {},
      headings: [],
      Component: () => null,
    };
    const serialized = JSON.stringify(serializablePageForClient(page, false));
    expect(serialized).not.toContain("secret body");
    expect(JSON.stringify(serializablePageForClient(page, true))).toContain("secret body");
  });
});
