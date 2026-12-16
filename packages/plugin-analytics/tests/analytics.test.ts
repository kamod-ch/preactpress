import { describe, expect, it } from "vitest";
import { createAdapter, createTracker, matomoAdapter, publicRoute } from "../src/index.js";

describe("analytics", () => {
  it("counts navigation once, strips queries, and stays quiet without consent", async () => {
    const sent: string[] = [];
    const adapter = matomoAdapter({
      provider: "matomo",
      enabled: true,
      consent: true,
      siteId: "6",
      url: "https://matomo.example.test",
    });
    const tracker = createTracker(adapter, async (url) => {
      sent.push(url);
    });
    await tracker.page("/docs/guide?q=secret&token=abc#results");
    await tracker.page("/docs/guide?q=secret");
    await tracker.page("/docs/api");
    await tracker.page("/docs/guide");
    expect(sent.filter((url) => url.includes("action_name=pageview"))).toHaveLength(3);
    expect(sent.some((url) => url.includes("action_name=entry"))).toBe(true);
    expect(sent[0]).toContain("idsite=6");
    expect(sent[0]).not.toContain("secret");
    expect(sent[0]).not.toContain("token");
    expect(publicRoute("/docs/guide?q=hello")).toBe("/docs/guide");
    await tracker.event("install", "/docs/guide?q=hello");
    await tracker.event("example", "/docs/guide");
    expect(sent.filter((url) => url.includes("action_name=install"))).toHaveLength(1);
    expect(sent.filter((url) => url.includes("action_name=example"))).toHaveLength(1);

    const blocked = createTracker(
      matomoAdapter({
        provider: "matomo",
        enabled: true,
        consent: false,
        siteId: "6",
        url: "https://matomo.example.test",
      }),
      async () => {
        throw new Error("offline");
      },
    );
    await expect(blocked.page("/docs")).resolves.toBeUndefined();
    const failing = createTracker(adapter, async () => {
      throw new Error("offline");
    });
    await expect(failing.page("/docs")).rejects.toThrow("offline");
    expect(failing.requests).toEqual([]);
    expect(
      createAdapter({ provider: "plausible" }).request({ name: "pageview", route: "/" }),
    ).toBeUndefined();
    expect(
      createAdapter({ provider: "kamod" }).request({ name: "entry", route: "/" }),
    ).toBeUndefined();
  });
});
