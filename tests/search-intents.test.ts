import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");

describe("search intents", () => {
  it("maps nine unique routes onto existing pages with unique titles", async () => {
    const intents = JSON.parse(
      await readFile(path.join(root, "templates/docs/data/search-intents.json"), "utf8"),
    ) as Array<{ route: string; target: string; status: string }>;
    expect(intents).toHaveLength(9);
    expect(new Set(intents.map((item) => item.route)).size).toBe(9);
    expect(new Set(intents.map((item) => item.target)).size).toBe(9);
    const config = await readFile(path.join(root, "templates/docs/.preactpress/config.ts"), "utf8");
    const table = await readFile(path.join(root, "templates/docs/guide/search-intents.md"), "utf8");
    const titles: string[] = [];
    for (const intent of intents) {
      expect(intent.status).toBe("published");
      expect(config).toContain(`"${intent.route}": "${intent.target}"`);
      expect(table).toContain(`\`${intent.route}\``);
      const rel = intent.target.replace(/^\//, "");
      const file = path.join(root, "templates/docs", `${rel}.md`);
      const source = await readFile(file, "utf8");
      const title = source.match(/^title: (.+)$/m)?.[1];
      expect(title, intent.target).toBeTruthy();
      titles.push(title ?? "");
      expect(source.toLowerCase()).toContain("limit");
    }
    expect(new Set(titles).size).toBe(titles.length);
  });
});
