import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertRelativeDocsPath,
  createDocsAiJson,
  validateDocsAiJson,
  writeProjectAiJson,
} from "../src/node/aiJson.js";

describe("ai.json", () => {
  it("writes a minimal v1 document and leaves a foreign file unchanged", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "preactpress-ai-json-"));
    try {
      const disabled = await writeProjectAiJson(root, undefined);
      expect(disabled.status).toBe("disabled");
      await expect(fs.access(path.join(root, "ai.json"))).rejects.toThrow();

      const document = createDocsAiJson("Docs");
      expect(validateDocsAiJson(document)).toEqual([]);
      expect(document.commands).toEqual({});
      expect(document).not.toHaveProperty("permissions");
      const written = await writeProjectAiJson(root, document);
      expect(written.status).toBe("written");
      const again = await writeProjectAiJson(root, document);
      expect(again.status).toBe("unchanged");

      const foreign = '{\n  "owned": true\n}\n';
      await fs.writeFile(path.join(root, "ai.json"), foreign, "utf8");
      const conflict = await writeProjectAiJson(root, document);
      expect(conflict.status).toBe("conflict");
      expect(await fs.readFile(path.join(root, "ai.json"), "utf8")).toBe(foreign);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it("rejects a schema error, an absolute docs path, and a repeated base", () => {
    expect(
      validateDocsAiJson({ version: 1, project: {}, commands: {}, extra: true }).length,
    ).toBeGreaterThan(0);
    expect(() => assertRelativeDocsPath("/docs/guide.md", "/docs")).toThrow(/relative/);
    expect(() => assertRelativeDocsPath("docs/docs/guide.md", "/docs")).toThrow(/repeats/);
    expect(assertRelativeDocsPath("guide/index.md", "/docs")).toBe("guide/index.md");
    const withDocs = createDocsAiJson("Docs", "guide/index.md");
    expect(withDocs.context?.docs).toBe("guide/index.md");
    expect(withDocs.context?.docs.startsWith("/")).toBe(false);
  });
});
