import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createTestResolvedConfig } from "@kamod-ch/preactpress/plugin-testkit";
import { describe, expect, it } from "vitest";
import { assignOgImage, ogRelativePath, pngSize, renderOgPng } from "../src/index.js";

describe("og images", () => {
  it("renders stable 1200x630 images and keeps a provided image", async () => {
    const longTitle =
      "Über die Komponentenbibliothek und ihre sehr langen Seitentitel für Open Graph";
    const first = renderOgPng({
      title: longTitle,
      project: "PreactPress",
      subtitle: "Handbuch",
      version: "3.3.3",
    });
    const second = renderOgPng({
      title: longTitle,
      project: "PreactPress",
      subtitle: "Handbuch",
      version: "3.3.3",
    });
    expect(pngSize(first)).toEqual({ width: 1200, height: 630 });
    expect(second.equals(first)).toBe(true);
    expect(
      pngSize(renderOgPng({ title: "Missing logo", project: "PreactPress", logo: false })).width,
    ).toBe(1200);
    const withLogo = renderOgPng({ title: "Logo", project: "PreactPress", logo: true });
    expect(withLogo.equals(first)).toBe(false);
    expect(ogRelativePath("/guide/start", "de")).toBe("og/de/guide/start.png");
    expect(ogRelativePath("/", "en")).toBe("og/en/index.png");

    const root = await fs.mkdtemp(path.join(os.tmpdir(), "pp-og-"));
    const site = createTestResolvedConfig({
      root,
      outDir: path.join(root, "dist"),
      site: {
        title: "PreactPress",
        description: "Docs",
        base: "/docs/",
        lang: "de",
        url: "https://example.test",
      },
    });
    const custom = await assignOgImage(
      {
        kind: "markdown",
        title: "Custom",
        headings: [],
        meta: {},
        html: "",
        image: "/already.png",
      },
      {
        ...site,
        route: "/guide",
        config: site,
        command: "build",
        mode: "production",
        logger: site.logger,
      },
      {},
    );
    expect(custom).toBeUndefined();
    const generated = await assignOgImage(
      {
        kind: "markdown",
        title: "Überblick",
        description: "Untertitel",
        headings: [],
        meta: {},
        html: "",
      },
      {
        ...site,
        route: "/guide/start",
        config: site,
        command: "build",
        mode: "production",
        logger: site.logger,
      },
      { project: "PreactPress", version: "3.3.3", logo: "missing-logo.png" },
    );
    expect(generated?.image).toBe("https://example.test/docs/og/de/guide/start.png");
    expect(generated?.image).not.toContain("/docs/docs");
    const samples = [
      [
        "overview",
        renderOgPng({
          title: "Überblick",
          project: "PreactPress",
          subtitle: "Deutsch",
          version: "3.3.3",
        }),
      ],
      [
        "english",
        renderOgPng({
          title: "Getting started",
          project: "PreactPress",
          subtitle: "English",
          version: "3.3.3",
        }),
      ],
      ["long", first],
    ] as const;
    for (const [name, png] of samples) {
      await fs.writeFile(path.join(root, `${name}.png`), png);
    }
    expect(
      await fs.readFile(path.join(root, "dist", "og", "de", "guide", "start.png")),
    ).toBeInstanceOf(Buffer);
  });
});
