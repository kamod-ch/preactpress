import { describe, expect, it } from "vitest";
import {
  attachToChangelog,
  compareManifests,
  compareOpenApi,
  failOnBreaking,
  type ApiManifest,
} from "../src/index.js";

const button = (
  props: ApiManifest["exports"][number]["props"],
  extra: Partial<ApiManifest["exports"][number]> = {},
) => ({
  name: "Button",
  kind: "component" as const,
  source: "src/Button.tsx",
  props,
  ...extra,
});

describe("api diff", () => {
  it("reports breaks, reviews, docs-only changes, re-exports, and collisions", () => {
    const before: ApiManifest = {
      version: "1.0.0",
      exports: [
        button([
          { name: "label", type: "string", required: true, defaultValue: "OK" },
          { name: "tone", type: '"info" | "warn"', description: "Old" },
        ]),
        { name: "Card", kind: "component", reexportOf: "./Card" },
        { name: "Gone", kind: "function", source: "src/gone.ts" },
        { name: "Clash", kind: "type" },
        { name: "Clash", kind: "value" },
      ],
    };
    const after: ApiManifest = {
      version: "1.1.0",
      exports: [
        button([
          { name: "label", type: "string", required: true, defaultValue: "Save" },
          { name: "tone", type: '"info" | "danger"', description: "New" },
          { name: "compact", type: "boolean" },
          { name: "id", type: "string", required: true },
        ]),
        { name: "Card", kind: "component", reexportOf: "./Card" },
        { name: "Panel", kind: "component" },
        { name: "Clash", kind: "type" },
      ],
    };
    const diff = compareManifests(before, after);
    expect(
      diff.entries.some((entry) => entry.impact === "removed export" && entry.id === "Gone"),
    ).toBe(true);
    expect(diff.entries.some((entry) => entry.impact === "possible rename")).toBe(true);
    expect(diff.entries.some((entry) => entry.impact === "new required prop")).toBe(true);
    expect(diff.entries.some((entry) => entry.impact === "new optional field")).toBe(true);
    expect(
      diff.entries.some(
        (entry) => entry.change === "needs-review" && entry.impact.includes("union"),
      ),
    ).toBe(true);
    expect(diff.entries.some((entry) => entry.impact === "default changed")).toBe(true);
    expect(diff.entries.some((entry) => entry.change === "docs")).toBe(true);
    expect(diff.entries.some((entry) => entry.id === "Card")).toBe(false);
    expect(diff.entries.some((entry) => entry.impact === "name collision")).toBe(true);
    expect(compareManifests(before, before).entries).toEqual([]);
    expect(failOnBreaking(diff)).toBe(1);
    expect(failOnBreaking(compareManifests(before, { ...before, version: "1.0.1" }))).toBe(0);
    const notes = attachToChangelog("# Changelog\n\n## 1.1.0", diff);
    expect(notes).toContain("## API diff");
    expect(notes).toContain("1.1.0");
    expect(
      compareOpenApi(
        { paths: { "GET /pets": { parameters: [] } } },
        { paths: { "GET /pets": { parameters: [{ name: "limit", required: true }] } } },
      ).entries[0]?.impact,
    ).toBe("new required parameter");
  });
});
