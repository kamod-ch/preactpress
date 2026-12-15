import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ComponentExchangeDocument } from "@preactpress/plugin-component-reference/exchange";
import {
  applyDesignManifest,
  designManifestPlugin,
  DesignManifestVersionError,
  fromDtcgTokenFiles,
  parseDesignManifest,
  resolveToken,
  validateExtensions,
} from "../src/index.js";

const fixturePath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/kamod-excerpt.json",
);
const document: ComponentExchangeDocument = {
  version: 1,
  entries: [
    {
      id: "@fixture/ui#Button",
      identity: { packageName: "@fixture/ui", exportName: "Button", qualifiedName: "Button" },
      props: [],
      examples: [],
      compounds: [],
      incomplete: [],
      variants: [],
      slots: [],
    },
    {
      id: "@fixture/ui#Input",
      identity: { packageName: "@fixture/ui", exportName: "Input", qualifiedName: "Input" },
      props: [],
      examples: [],
      compounds: [],
      incomplete: [],
      variants: [],
      slots: [],
    },
  ],
};

describe("design manifest", () => {
  it("resolves Button and Input in light and dark without inferring accessibility", async () => {
    const design = parseDesignManifest(JSON.parse(await readFile(fixturePath, "utf8")));
    expect(design.synthetic).toBe(true);
    const light = applyDesignManifest(document, design, "light");
    const dark = applyDesignManifest(document, design, "dark");
    const buttonLight = light.find((item) => item.entry.identity.exportName === "Button");
    const buttonDark = dark.find((item) => item.entry.identity.exportName === "Button");
    const input = light.find((item) => item.entry.identity.exportName === "Input");
    const background = buttonLight?.tokens.find((token) => token.id === "button.background");
    const backgroundDark = buttonDark?.tokens.find((token) => token.id === "button.background");
    expect(background?.value).toBe("#ffffff");
    expect(background?.chain).toEqual(["button.background", "color.background"]);
    expect(background?.source).toBe("components/kamod.json");
    expect(background?.mode).toBe("light");
    expect(background?.cssVariable).toBe("--button-background");
    expect(backgroundDark?.value).toBe("#111111");
    expect(buttonLight?.entry.variants).toEqual(["default", "outline"]);
    expect(buttonLight?.a11yStatus).toBe("documented");
    expect(
      buttonLight?.tokens.some((token) => token.id === "button.missing" && token.missing),
    ).toBe(true);
    expect(input?.a11yStatus).toBe("missing");
    expect(input?.a11y).toBeUndefined();
    expect(input?.entry.incomplete).toContain("a11y");
  });

  it("reports alias cycles, rejects an unknown version, and ignores a missing optional file", async () => {
    const design = parseDesignManifest({
      version: 1,
      themes: [],
      tokens: [
        { id: "cycle.a", path: "cycle.a", value: "{cycle.b}", source: "synthetic-cycle" },
        { id: "cycle.b", path: "cycle.b", value: "{cycle.a}", source: "synthetic-cycle" },
      ],
      components: [],
    });
    expect(resolveToken(design.tokens, "cycle.a").cycle).toBe(true);
    expect(() =>
      parseDesignManifest({ version: 2, themes: [], tokens: [], components: [] }),
    ).toThrow(DesignManifestVersionError);
    expect(
      validateExtensions({ "com.kamod.color-alpha": 0.9, "not a key": true, nested: { a: 1 } }),
    ).toEqual({
      "com.kamod.color-alpha": 0.9,
    });
    const plugin = designManifestPlugin({ manifest: "missing-design.json" });
    await expect(
      plugin.config?.({}, { root: "/tmp/preactpress-missing-design" }),
    ).resolves.toBeUndefined();
  });
});

describe("kamod token files", () => {
  const tokensRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../../kamod-ui/packages/themes/tokens",
  );

  it("accepts the sibling Kamod token shape when that checkout is present", async () => {
    let components: unknown;
    let cssNames: Record<string, string>;
    let light: unknown;
    try {
      components = JSON.parse(
        await readFile(path.join(tokensRoot, "components/kamod.json"), "utf8"),
      );
      cssNames = JSON.parse(await readFile(path.join(tokensRoot, "css-names.json"), "utf8"));
      light = JSON.parse(
        await readFile(path.join(tokensRoot, "semantic/kamod/light.json"), "utf8"),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        console.info(
          "kamod compatibility check skipped: sibling kamod-ui token files are not in this checkout",
        );
        return;
      }
      throw error;
    }
    const design = fromDtcgTokenFiles({
      components,
      cssNames,
      componentSource: "components/kamod.json",
      modes: [{ mode: "light", semantic: light, source: "semantic/kamod/light.json" }],
    });
    const foreground = design.tokens.find((token) => token.id === "button.foreground");
    expect(foreground?.id).toBe("button.foreground");
    expect(foreground?.value).toBe("{color.background}");
    expect(foreground?.extensions?.["com.kamod.color-alpha"]).toBeUndefined();
    const hover = design.tokens.find((token) => token.id === "button.hover-background");
    expect(hover?.extensions?.["com.kamod.color-alpha"]).toBe(0.9);
    expect(design.cssNames?.["button.foreground"]).toBe("--button-foreground");
    const resolved = resolveToken(design.tokens, "button.foreground", "light", design.cssNames);
    expect(resolved.id).toBe("button.foreground");
    expect(resolved.chain.slice(0, 2)).toEqual(["button.foreground", "color.background"]);
    expect(resolved.missing).toBe(true);
  });
});
