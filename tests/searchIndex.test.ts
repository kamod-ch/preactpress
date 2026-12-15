import { afterEach, describe, expect, it, vi } from "vitest";
import { scoreSearchEntry, selectSearchHits, type SearchEntry } from "../src/client/searchScore.js";
import { loadSearchIndex, resetSearchIndexCache } from "../src/client/useSiteSearch.js";
import { rankSearchHits, resetSearchWorker } from "../src/client/searchWorkerClient.js";

afterEach(() => {
  resetSearchIndexCache();
  resetSearchWorker();
  vi.unstubAllGlobals();
});

describe("search hits", () => {
  it("keeps the typo fallback and ranks exact titles and props above description", () => {
    const routing: SearchEntry = { route: "/guide/routing", title: "Routing" };
    expect(selectSearchHits([routing], "routng").map((hit) => hit.route)).toEqual([
      "/guide/routing",
    ]);
    const prop = scoreSearchEntry(
      { route: "/button", title: "Button", tags: ["variant"] },
      "variant",
    );
    const description = scoreSearchEntry(
      { route: "/other", title: "Other", description: "variant in the body" },
      "variant",
    );
    expect(prop).toBeGreaterThan(description);

    const page: SearchEntry = {
      route: "/guide/routing",
      title: "Routing",
      sections: [
        { id: "base", text: "Base URL", context: "Routing" },
        { id: "base", text: "Base URL again", context: "Routing" },
      ],
    };
    const hits = selectSearchHits([page], "base");
    expect(hits.filter((hit) => hit.hash === "base")).toHaveLength(1);
    expect(hits[0]?.hash).toBe("base");
  });

  it("shares one in-flight request and falls back to the array index", async () => {
    let calls = 0;
    let release: (value: unknown) => void = () => {};
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return pending.then((data) => ({ ok: true, json: async () => data }));
    });
    const first = loadSearchIndex("/manual/", { locale: "en" });
    const second = loadSearchIndex("/manual/", { locale: "en" });
    expect(calls).toBe(1);
    release([{ route: "/guide/routing", title: "Routing", locale: "en" }]);
    await expect(first).resolves.toHaveLength(1);
    await expect(second).resolves.toHaveLength(1);
  });

  it("loads only the matching shard and reports a missing file", async () => {
    const files = new Map<string, unknown>([
      [
        "/docs/preactpress-search.json",
        {
          version: 1,
          shards: [
            { locale: "en", file: "preactpress-search/en--current--site.json" },
            { locale: "de", file: "preactpress-search/de--current--site.json" },
          ],
        },
      ],
      ["/docs/preactpress-search/en--current--site.json", [{ route: "/en", title: "English" }]],
    ]);
    vi.stubGlobal("fetch", (url: string) => {
      const data = files.get(url);
      if (!data) return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
      return Promise.resolve({ ok: true, json: async () => data });
    });
    await expect(loadSearchIndex("/docs/", { locale: "en" })).resolves.toEqual([
      { route: "/en", title: "English" },
    ]);
    await expect(loadSearchIndex("/docs/", { locale: "de" })).rejects.toThrow(/404/);
  });

  it("scores 100, 1000, and 10000 pages on the main thread", () => {
    const sizes = [100, 1_000, 10_000];
    const samples = sizes.map((size) => {
      const entries: SearchEntry[] = Array.from({ length: size }, (_, index) => ({
        route: `/guide/page-${index}`,
        title: index === size - 1 ? "Routing" : `Page ${index}`,
        description: "A realistic page description with several words about configuration.",
        tags: ["variant", "size"],
        sections: [
          { id: "install", text: "Install", context: "Page" },
          { id: "usage", text: "Usage", context: "Page" },
        ],
      }));
      const started = performance.now();
      const hits = selectSearchHits(entries, "routng");
      return { size, ms: performance.now() - started, route: hits[0]?.route };
    });
    console.info("local search ranking", samples);
    expect(samples.every((sample) => sample.route === `/guide/page-${sample.size - 1}`)).toBe(true);
    expect(samples[2]?.ms).toBeLessThan(200);
  });

  it("keeps worker ranking aligned and ignores a superseded message", async () => {
    let constructed = 0;
    class FakeWorker {
      listeners = new Set<(event: MessageEvent) => void>();
      constructor() {
        constructed += 1;
      }
      terminate() {}
      addEventListener(type: string, listener: (event: MessageEvent) => void) {
        if (type === "message") this.listeners.add(listener);
      }
      removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
        this.listeners.delete(listener);
      }
      postMessage(data: {
        id: number;
        entries: SearchEntry[];
        query: string;
        locale?: string;
        version?: string;
        workspace?: string;
      }) {
        queueMicrotask(() => {
          const hits = selectSearchHits(
            data.entries,
            data.query,
            data.locale,
            data.version,
            data.workspace,
          );
          const event = { data: { id: data.id, hits } } as MessageEvent;
          for (const listener of this.listeners) listener(event);
        });
      }
    }
    vi.stubGlobal("Worker", FakeWorker);
    const entries: SearchEntry[] = [
      { route: "/z", title: "Routing notes" },
      { route: "/a", title: "Routing" },
    ];
    expect(
      await rankSearchHits(entries, "routing", undefined, undefined, undefined, false),
    ).toEqual(selectSearchHits(entries, "routing"));
    expect(constructed).toBe(0);
    const first = rankSearchHits(entries, "routing", undefined, undefined, undefined, true);
    const second = rankSearchHits(entries, "routing", undefined, undefined, undefined, true);
    expect(await first).toBeUndefined();
    expect(await second).toEqual(selectSearchHits(entries, "routing"));
    expect(constructed).toBe(1);
  });
});
