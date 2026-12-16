import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  diffSections,
  draftIsExcluded,
  isReviewed,
  splitSections,
  suggestTranslation,
  writeDraft,
} from "../src/index.js";

const source = `---
title: Guide
---

# Start

The first paragraph explains the install.

## Keep

\`\`\`ts
const value = 1;
\`\`\`

Use PreactPress in the example.
`;

const german = `---
title: Guide
i18n: reviewed
---

# Start

Der erste Absatz erklärt die Installation.

## Keep

\`\`\`ts
const value = 1;
\`\`\`
`;

describe("translation drafts", () => {
  it("detects a changed paragraph, a moved heading, identical code, a missing page, and a reviewed file", async () => {
    const sourceSections = splitSections(source);
    const changed = source.replace(
      "The first paragraph explains the install.",
      "The first paragraph explains the upgrade.",
    );
    const diff = diffSections(sourceSections, splitSections(changed));
    expect(diff.changed.some((entry) => entry.id === "start")).toBe(true);
    expect(diff.unchanged).toContain("keep");
    const moved = diffSections(sourceSections, [...sourceSections].reverse());
    expect(moved.moved.length).toBeGreaterThan(0);
    expect(diffSections(sourceSections, []).missing.map((section) => section.id)).toEqual([
      "start",
      "keep",
    ]);

    const suggestion = suggestTranslation({
      route: "/guide/start",
      locale: "de",
      source,
      glossary: [
        { source: "PreactPress", target: "PreactPress" },
        { source: "Kamod", target: "" },
      ],
      translate: (text) =>
        text.replace(
          "The first paragraph explains the install.",
          "Der erste Absatz erklärt die Installation.",
        ),
    });
    expect(suggestion?.markdown).toContain("```ts\nconst value = 1;\n```");
    expect(suggestion?.markdown).toContain("draft: true");
    expect(suggestion?.markdown).not.toContain("@@");
    expect(suggestion?.review).toContain("unclear");
    expect(
      suggestTranslation({
        route: "/guide/start",
        locale: "de",
        source,
        existing: german,
        translate: (text) => text,
      }),
    ).toBeUndefined();
    expect(isReviewed(german)).toBe(true);

    const root = await fs.mkdtemp(path.join(os.tmpdir(), "pp-i18n-"));
    const relative = await writeDraft(root, suggestion!);
    expect(draftIsExcluded(relative)).toBe(true);
    expect(relative.startsWith(path.join(".preactpress", "i18n-drafts"))).toBe(true);
    const written = await fs.readFile(path.join(root, relative), "utf8");
    expect(written).toContain("i18nStatus: suggestion");
  });
});
