import { describe, expect, it } from "vitest";
import { auditAiExports, hasDoubleBasePrefix, toKamodAuditReport } from "../src/node/aiAudit.js";
import type { AiCatalog } from "../src/node/aiCatalog.js";

const catalog: AiCatalog = {
  version: 1,
  symbols: [{ id: "typedoc#add", name: "add", route: "/reference/add", packageName: "typedoc" }],
  components: [
    {
      id: "ui#Button",
      name: "Button",
      packageName: "ui",
      route: "/components/button",
      props: [{ name: "variant", defaultValue: "solid" }],
      examples: [{ id: "basic", source: "export const demo = true;" }],
    },
  ],
  tokens: [],
  ambiguousNames: [],
};

describe("ai audit", () => {
  it("passes complete exports and reports a removed prop anchor", () => {
    const pages = [
      { route: "/guide", markdown: "See [Button](/components/button)." },
      { route: "/components/button", markdown: 'id="prop-variant"' },
      { route: "/reference/add", markdown: "# add" },
    ];
    const passed = auditAiExports({
      pages,
      expectedRoutes: pages.map((page) => page.route),
      catalog,
      pageText: Object.fromEntries(pages.map((page) => [page.route, page.markdown])),
      min: { "ai/links-valid": 1 },
    });
    expect(passed.failures).toEqual([]);

    const removed = auditAiExports({
      pages,
      expectedRoutes: pages.map((page) => page.route),
      catalog,
      pageText: {
        ...Object.fromEntries(pages.map((page) => [page.route, page.markdown])),
        "/components/button": "no anchor",
      },
    });
    expect(removed.failures).toContain("ai/components-complete");
    const rule = removed.rules.find((entry) => entry.id === "ai/components-complete");
    expect(rule?.numerator).toBe(0);
    expect(rule?.denominator).toBe(1);
  });

  it("marks rules without inputs as not applicable", () => {
    const report = auditAiExports({
      pages: [],
      expectedRoutes: [],
      catalog: { ...catalog, symbols: [], components: [] },
    });
    expect(report.rules.every((rule) => rule.status === "not-applicable")).toBe(true);
    expect(report.failures).toEqual([]);
  });

  it("detects a doubled site base and maps failures onto the Kamod llm_context shape", () => {
    expect(hasDoubleBasePrefix("https://example.com/docs/docs/guide", "/docs")).toBe(true);
    expect(hasDoubleBasePrefix("https://example.com/docs/guide", "/docs")).toBe(false);
    const report = auditAiExports({
      pages: [{ route: "/guide", markdown: "[missing](/missing)" }],
      expectedRoutes: ["/guide"],
      linkTargets: ["/guide"],
    });
    const kamod = toKamodAuditReport(report, {
      url: "https://example.com",
      auditedAt: "1970-01-01T00:00:00.000Z",
      title: "Docs",
    });
    expect(kamod.categoryScores[0]?.category).toBe("llm_context");
    expect(kamod.auditedAt).toBe("1970-01-01T00:00:00.000Z");
    expect(kamod.categoryScores[0]?.issues[0]?.id).toBe("ai/links-valid");
  });
});
