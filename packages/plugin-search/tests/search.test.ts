import { describe, expect, it } from "vitest";
import {
  combineHits,
  createSearchSession,
  localSearchProvider,
  semanticSearchProvider,
  type SearchDocument,
} from "../src/index.js";

const documents: SearchDocument[] = [
  {
    id: "button",
    route: "/api/button",
    title: "Button",
    text: "Pressable control",
    section: "props",
    tags: ["api"],
  },
  {
    id: "group",
    route: "/api/button-group",
    title: "ButtonGroup",
    text: "Groups buttons",
    section: "props",
    tags: ["api"],
  },
  {
    id: "guide",
    route: "/guide",
    title: "Getting started",
    text: "Install the Button component",
    tags: ["guide"],
  },
];

describe("search providers", () => {
  it("keeps section links and lets an exact API name beat a semantic neighbor", async () => {
    const local = localSearchProvider();
    const lexical = await local.search({ text: "Button", filter: { tags: ["api"] } }, documents);
    expect(lexical[0]).toMatchObject({ id: "button", href: "/api/button#props" });
    expect(lexical.map((hit) => hit.id)).not.toContain("guide");

    const semantic = semanticSearchProvider({
      enabled: true,
      model: "test-vectors",
      embed: (text) => (text.toLowerCase().includes("button") ? [1, 0] : [0, 1]),
      vectors: { button: [0.2, 0.8], group: [1, 0], guide: [0, 1] },
    });
    const neighbors = await semantic.search({ text: "Button" }, documents);
    expect(neighbors[0]?.id).toBe("group");
    const combined = combineHits(lexical, neighbors);
    expect(combined[0]?.id).toBe("button");
  });

  it("stays disabled, reports loading, and honors abort", async () => {
    const disabled = semanticSearchProvider();
    expect(await disabled.search({ text: "Button" }, documents)).toEqual([]);
    const session = createSearchSession(localSearchProvider(), documents);
    expect(session.status).toBe("idle");
    const pending = session.search({ text: "Button" });
    expect(session.status).toBe("loading");
    expect((await pending)[0]?.id).toBe("button");
    expect(session.status).toBe("ready");

    const controller = new AbortController();
    controller.abort();
    const failing = createSearchSession(localSearchProvider(), documents);
    await expect(failing.search({ text: "Button", signal: controller.signal })).rejects.toThrow(
      /aborted/i,
    );
    expect(failing.status).toBe("error");
  });
});
