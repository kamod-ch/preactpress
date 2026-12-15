import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { extractComponentEntry } from "../src/extract/typescript.js";
import {
  applyPropOverrides,
  exchangeFromApiManifest,
  exchangeFromComponentEntry,
  exchangeFromComponentManifest,
  mergeExchangeDocuments,
  serializeExchange,
} from "../src/exchange.js";
import type { ApiManifest } from "@preactpress/plugin-typedoc/types";
import type { ComponentManifest } from "../src/types/index.js";

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/ui-kit",
);
const packageName = "@fixture/ui-kit";

function extracted(source: string, exportName: string) {
  return extractComponentEntry({
    root: fixtureRoot,
    source,
    exportName,
    tsconfig: "tsconfig.json",
  });
}

function exchange(source: string, exportName: string, qualifiedName = exportName) {
  return exchangeFromComponentEntry(extracted(source, exportName), {
    packageName,
    exportName,
    qualifiedName,
  });
}

describe("component exchange", () => {
  it("keeps Button unions, variants, and inherited HTML attributes", () => {
    const button = exchange("src/Button.tsx", "Button");
    const variant = button.props.find((prop) => prop.name === "variant");
    const disabled = button.props.find((prop) => prop.name === "disabled");
    expect(variant?.type).toContain("ButtonVariant");
    expect(button.props.some((prop) => prop.name === "href")).toBe(true);
    expect(disabled?.inheritedFrom).toMatch(/HTML/);
    expect(serializeExchange({ version: 1, entries: [button] })).not.toMatch(/\/home\/|\/Users\//);
  });

  it("extracts Input, Badge, Card, and Dialog without collapsing compound exports", () => {
    const input = exchange("src/Input.tsx", "Input");
    const badge = exchange("src/Badge.tsx", "Badge");
    const card = exchange("src/Card.tsx", "Card");
    const dialog = exchange("src/Dialog.tsx", "Dialog");
    const content = exchange("src/Dialog.tsx", "DialogContent", "Dialog.DialogContent");
    dialog.compounds = [`${packageName}#Dialog.DialogContent`];
    expect(input.props.some((prop) => prop.name === "placeholder")).toBe(true);
    expect(badge.props.some((prop) => prop.name === "tone")).toBe(true);
    expect(card.props.some((prop) => prop.name === "title")).toBe(true);
    expect(dialog.id).not.toBe(content.id);
    expect(dialog.compounds).toEqual([`${packageName}#Dialog.DialogContent`]);
    expect(JSON.stringify(dialog.props)).not.toContain("presentation");
    expect(content.props.some((prop) => prop.name === "presentation")).toBe(true);
  });

  it("distinguishes the same export name from two packages", () => {
    const left = exchangeFromComponentEntry(extracted("src/Button.tsx", "Button"), {
      packageName: "@fixture/left",
      exportName: "Button",
      qualifiedName: "Button",
    });
    const right = exchangeFromComponentEntry(extracted("src/Button.tsx", "Button"), {
      packageName: "@fixture/right",
      exportName: "Button",
      qualifiedName: "Button",
    });
    const merged = mergeExchangeDocuments([
      { version: 1, entries: [left] },
      { version: 1, entries: [right] },
    ]);
    expect(merged.entries.map((entry) => entry.id).sort()).toEqual([
      "@fixture/left#Button",
      "@fixture/right#Button",
    ]);
  });

  it("marks unresolved generics and keeps override type conflicts visible", () => {
    const box = exchange("src/Box.tsx", "Box");
    const value = box.props.find((prop) => prop.name === "value");
    expect(value?.incomplete).toContain("unresolved-generic");
    expect(box.incomplete).toContain("value:unresolved-generic");
    const overridden = applyPropOverrides(box, [{ name: "value", type: "string" }]);
    const next = overridden.props.find((prop) => prop.name === "value");
    expect(next?.type).toBe("string");
    expect(next?.typeConflict).toEqual({ extracted: "T", override: "string" });
  });

  it("serializes the same document twice and adapts old manifests", () => {
    const button = exchange("src/Button.tsx", "Button");
    button.source = { file: "/home/builder/src/Button.tsx", line: 4 };
    const document = { version: 1 as const, entries: [button] };
    expect(serializeExchange(document)).toBe(serializeExchange(document));
    expect(serializeExchange(document)).not.toContain("/home/builder");
    expect(serializeExchange(document)).toContain("src/Button.tsx");

    const legacy: ComponentManifest = {
      version: 1,
      generatedAt: "2020-01-01T00:00:00.000Z",
      sourceHash: "legacy",
      components: {
        Badge: {
          name: "Badge",
          exportName: "Badge",
          props: [{ name: "tone", type: "string", required: false }],
          tags: ["component"],
        },
      },
    };
    const adapted = exchangeFromComponentManifest(legacy, "@fixture/legacy");
    expect(adapted.entries[0]?.id).toBe("@fixture/legacy#Badge");
    expect(serializeExchange(adapted)).not.toContain("2020-01-01");

    const api: ApiManifest = {
      version: 1,
      generatedAt: "2020-01-01T00:00:00.000Z",
      sourceHash: "api",
      baseRoute: "/api",
      outputDir: "api",
      modules: [],
      tree: [],
      symbols: {
        Button: {
          id: "Button",
          kind: "function",
          name: "Button",
          qualifiedName: "ui.Button",
          slug: "button",
          route: "/api/button",
          tags: ["component"],
          signatures: [{ name: "Button", parameters: [] }],
        },
        ButtonProps: {
          id: "ButtonProps",
          kind: "interface",
          name: "ButtonProps",
          qualifiedName: "ButtonProps",
          slug: "button-props",
          route: "/api/button-props",
          members: ["ButtonProps.variant"],
        },
        "ButtonProps.variant": {
          id: "ButtonProps.variant",
          kind: "property",
          name: "variant",
          qualifiedName: "ButtonProps.variant",
          slug: "variant",
          route: "/api/button-props#variant",
          type: { text: '"default" | "outline"' },
          flags: { isOptional: true },
          description: "Visual style",
        },
      },
    };
    const fromApi = exchangeFromApiManifest(api, "@fixture/api");
    const apiButton = fromApi.entries.find((entry) => entry.identity.exportName === "Button");
    expect(apiButton?.id).toBe("@fixture/api#ui.Button");
    expect(apiButton?.props.some((prop) => prop.name === "variant")).toBe(true);
  });
});
