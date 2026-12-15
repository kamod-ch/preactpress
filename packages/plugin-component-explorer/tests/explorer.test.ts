import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import type { ComponentExchangeDocument } from "@preactpress/plugin-component-reference/exchange";
import { describeContrast } from "../src/contrast.js";
import { renderExplorerHtml } from "../src/render.js";
import { componentSearchRecords, planComponentPages } from "../src/routes.js";
import {
  buildExplorerTsx,
  controlStateAfterPlaygroundEdit,
  initialControlState,
  type ExplorerDemo,
} from "../src/state.js";

const button: ExplorerDemo = {
  id: "Button",
  importSource: "./Button",
  exportName: "Button",
  exampleHtml:
    '<button type="button" class="pp-explorer-preview" data-pp-explorer-preview data-variant="default">Save</button>',
  source: "export function Button() { return <button>Save</button>; }",
  controls: [
    {
      name: "variant",
      kind: "union",
      options: ["default", "outline"],
      defaultPresent: true,
      defaultValue: "default",
    },
    { name: "disabled", kind: "boolean" },
    { name: "label", kind: "text", defaultValue: "" },
    { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "Save" },
  ],
  preview: { classProp: "variant", textProp: "children" },
  a11y: { keyboard: "Enter and Space", focus: "Browser ring", slots: "children" },
};

const document: ComponentExchangeDocument = {
  version: 1,
  entries: [
    {
      id: "@kit/ui#Button",
      identity: { packageName: "@kit/ui", exportName: "Button", qualifiedName: "Button" },
      props: [
        {
          name: "variant",
          type: '"default" | "outline"',
          required: false,
          defaultValue: "default",
        },
        { name: "children", type: "ComponentChildren", required: false },
      ],
      examples: [],
      compounds: ["@kit/ui#DialogContent"],
      incomplete: [],
      variants: ["default", "outline"],
      slots: ["children"],
    },
    {
      id: "@kit/ui#Card",
      identity: { packageName: "@kit/ui", exportName: "Card", qualifiedName: "Card" },
      props: [{ name: "children", type: "ComponentChildren", required: false }],
      examples: [],
      compounds: [],
      incomplete: [],
      variants: [],
      slots: ["children"],
    },
    {
      id: "@kit/ui#DialogContent",
      identity: {
        packageName: "@kit/ui",
        exportName: "DialogContent",
        qualifiedName: "Dialog.DialogContent",
      },
      props: [
        { name: "presentation", type: '"default" | "sheet"', required: false },
        { name: "children", type: "ComponentChildren", required: false },
      ],
      examples: [],
      compounds: [],
      incomplete: [],
      variants: [],
      slots: ["children"],
    },
    {
      id: "@other/ui#Button",
      identity: { packageName: "@other/ui", exportName: "Button", qualifiedName: "Button" },
      props: [{ name: "variant", type: "string", required: false }],
      examples: [],
      compounds: [],
      incomplete: [],
      variants: [],
      slots: [],
    },
  ],
};

describe("explorer controls", () => {
  it("distinguishes omitted props, false, and empty strings", () => {
    const state = initialControlState(button.controls);
    state.disabled = { present: true, value: "false" };
    state.label = { present: true, value: "" };
    const tsx = buildExplorerTsx(button, state);
    expect(tsx).toContain("disabled={false}");
    expect(tsx).toContain('label=""');
    expect(buildExplorerTsx(button, state, { hideDefaults: true })).not.toContain("variant=");
    expect(controlStateAfterPlaygroundEdit(state)).toBe(state);
  });

  it("keeps two control trees independent", () => {
    const first = initialControlState(button.controls);
    const second = initialControlState(button.controls);
    first.variant = { present: true, value: "outline" };
    expect(second.variant?.value).toBe("default");
    expect(buildExplorerTsx(button, first)).toContain('variant="outline"');
    expect(buildExplorerTsx(button, second)).toContain('variant="default"');
  });
});

describe("explorer pages", () => {
  it("renders static preview content and rejects unknown ids", () => {
    const html = renderExplorerHtml({ demo: button, entry: document.entries[0] });
    expect(html).toContain("Save");
    expect(html).toContain("./Button");
    expect(html).toContain("variant");
    expect(html).toContain("export function Button");
    expect(html).not.toContain('id="prop-variant"');
    const used = new Set<string>();
    const first = renderExplorerHtml({ demo: button, entry: document.entries[0], usedIds: used });
    const second = renderExplorerHtml({
      demo: { ...button, id: "Button" },
      entry: document.entries[0],
      usedIds: used,
    });
    expect(first).toContain('id="explorer-button-prop-variant"');
    expect(second).toContain('id="explorer-button-prop-variant-2"');
    expect(renderExplorerHtml({ error: "unknown", requestedId: "Nope" })).toContain(
      "Unknown component id",
    );
    expect(renderExplorerHtml({ error: "unregistered", requestedId: "Button" })).toContain(
      "No components are registered",
    );
  });

  it("keeps a hand-written route and separates two packages", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "pp-explorer-"));
    try {
      const planned = planComponentPages(document, ["/components/card"], root);
      expect(planned.collisions.some((item) => item.includes("/components/card"))).toBe(true);
      expect(
        planned.pages.some((page) => page.route === "/components/card" && page.collision),
      ).toBe(true);
      const routes = planned.pages.filter((page) => !page.collision).map((page) => page.route);
      expect(routes).toContain("/components/button");
      expect(routes).toContain("/components/button--other-ui");
      expect(routes).toContain("/components/dialogcontent");
      const buttonPage = planned.pages.find((page) => page.route === "/components/button");
      expect(buttonPage?.markdown).toContain("{#prop-variant}");
      expect(buttonPage?.markdown).toContain('<ComponentExplorer component="Button" />');
      const records = planned.pages.flatMap((page) => (page.record ? [page.record] : []));
      expect(
        records.some(
          (record) =>
            record.tags.includes("Button.variant") &&
            record.sections.some((section) => section.id === "prop-variant"),
        ),
      ).toBe(true);
      expect(records.some((record) => record.tags.includes("Button.missing"))).toBe(false);
      expect(
        records.filter((record) => record.tags.some((tag) => tag.endsWith(".children"))).length,
      ).toBeGreaterThan(1);
      expect(records.some((record) => record.title === "DialogContent")).toBe(true);
      const versioned = componentSearchRecords(
        {
          version: 1,
          entries: document.entries.filter(
            (entry) =>
              entry.identity.packageName === "@kit/ui" && entry.identity.exportName === "Button",
          ),
        },
        new Map([["@kit/ui#Button", "/components/button"]]),
        "2.0.0",
      );
      expect(versioned[0]?.version).toBe("2.0.0");
      expect(records).toBeDefined();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe("contrast", () => {
  it("measures hex pairs and leaves other values unevaluated", () => {
    const measured = describeContrast("#111111", "#ffffff");
    expect(measured.status).toBe("measured");
    expect(measured.note).toContain("not a WCAG certification");
    expect(describeContrast("{color.background}", "#ffffff").status).toBe("not-evaluated");
  });
});

describe("generated TSX", () => {
  const fixture = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../plugin-component-reference/fixtures/ui-kit",
  );
  const example = path.join(fixture, "src/_ExplorerExample.tsx");

  async function diagnostics(source: string): Promise<string[]> {
    await writeFile(example, source);
    const config = ts.readConfigFile(path.join(fixture, "tsconfig.json"), ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, fixture);
    const program = ts.createProgram([example], { ...parsed.options, noEmit: true });
    return ts
      .getPreEmitDiagnostics(program)
      .filter((item) => item.file?.fileName.endsWith("_ExplorerExample.tsx"))
      .map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n"));
  }

  it("compiles a real variant and reports a broken one", async () => {
    try {
      const state = initialControlState([
        {
          name: "variant",
          kind: "union",
          options: ["default", "outline"],
          defaultPresent: true,
          defaultValue: "outline",
        },
        { name: "children", kind: "text", slot: true, defaultPresent: true, defaultValue: "Save" },
      ]);
      const valid = buildExplorerTsx(
        {
          exportName: "Button",
          importSource: "./Button.js",
          controls: [
            {
              name: "variant",
              kind: "union",
              options: ["default", "outline"],
              defaultPresent: true,
              defaultValue: "outline",
            },
            {
              name: "children",
              kind: "text",
              slot: true,
              defaultPresent: true,
              defaultValue: "Save",
            },
          ],
        },
        state,
      );
      expect(await diagnostics(valid)).toEqual([]);
      const broken = valid.replace('variant="outline"', 'variant="nope"');
      expect(await diagnostics(broken)).not.toEqual([]);
      expect(await diagnostics("export function Example( {\n")).not.toEqual([]);
    } finally {
      await rm(example, { force: true });
    }
  });
});
