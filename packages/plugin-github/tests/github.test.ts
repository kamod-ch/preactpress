import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GithubStatusError, loadGithubSnapshot, renderGithubHtml } from "../src/index.js";

const TOKEN = "ghp_TESTTOKEN123";

function response(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 304 ? null : JSON.stringify(body), { status, headers });
}

describe("github snapshot", () => {
  it("covers success, empty data, cache validation, errors, and stale offline data", async () => {
    const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), "pp-gh-"));
    const pages: Record<string, unknown[]> = {
      releases: [
        {
          name: "One <script>",
          tag_name: "v1",
          html_url: "https://example.test/releases/v1",
          published_at: "2026-01-01T00:00:00Z",
        },
      ],
      issues: [
        { number: 4, title: "Bug & fix", html_url: "https://example.test/issues/4" },
        {
          number: 5,
          title: "Add docs",
          html_url: "https://example.test/pull/5",
          pull_request: { url: "https://example.test/pull/5" },
        },
      ],
      contributors: [{ login: "ada", html_url: "https://example.test/ada" }],
    };
    let calls = 0;
    const fetchImpl: typeof fetch = async (input, init) => {
      calls += 1;
      const url = String(input);
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
      if (url.includes("page=2")) return response(200, []);
      if (url.endsWith("/releases?per_page=100")) {
        return response(200, pages.releases, { etag: "abc", link: `<${url}&page=2>; rel="next"` });
      }
      if (url.includes("/issues")) return response(200, pages.issues);
      return response(200, pages.contributors);
    };
    const snapshot = await loadGithubSnapshot({
      owner: "kamod",
      repo: "example",
      cacheDir,
      fetchImpl,
      token: TOKEN,
      now: Date.parse("2026-12-15T00:00:00Z"),
    });
    expect(snapshot.releases).toHaveLength(1);
    expect(snapshot.issues.map((issue) => issue.kind)).toEqual(["issue", "pull"]);
    expect(snapshot.contributors[0]?.login).toBe("ada");
    const html = renderGithubHtml(snapshot);
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Bug &amp; fix");
    expect(html.includes(TOKEN)).toBe(false);
    expect(JSON.stringify(snapshot).includes(TOKEN)).toBe(false);
    expect(calls).toBeGreaterThan(3);

    const cached = await loadGithubSnapshot({
      owner: "kamod",
      repo: "example",
      cacheDir,
      token: TOKEN,
      fetchImpl: async (_input, init) => {
        expect(new Headers(init?.headers).get("if-none-match")).toBe("abc");
        return response(304, null, { etag: "abc" });
      },
    });
    expect(cached.releases[0]?.tag).toBe("v1");

    await expect(
      loadGithubSnapshot({
        owner: "kamod",
        repo: "empty",
        cacheDir: path.join(cacheDir, "empty"),
        fetchImpl: async () => response(200, []),
      }),
    ).resolves.toMatchObject({ releases: [], issues: [], contributors: [] });

    await expect(
      loadGithubSnapshot({
        owner: "kamod",
        repo: "example",
        cacheDir: path.join(cacheDir, "missing"),
        fetchImpl: async () => response(403, []),
      }),
    ).rejects.toBeInstanceOf(GithubStatusError);
    await expect(
      loadGithubSnapshot({
        owner: "kamod",
        repo: "example",
        cacheDir: path.join(cacheDir, "rate"),
        fetchImpl: async () => response(429, []),
      }),
    ).rejects.toBeInstanceOf(GithubStatusError);

    const offline = await loadGithubSnapshot({
      owner: "kamod",
      repo: "example",
      cacheDir,
      network: false,
      now: Date.parse("2026-12-15T00:00:00Z"),
    });
    expect(offline.stale).toBe(false);
    await expect(
      loadGithubSnapshot({
        owner: "kamod",
        repo: "example",
        cacheDir,
        network: false,
        stale: "error",
        now: Date.parse("2026-12-20T00:00:00Z"),
      }),
    ).rejects.toThrow(/stale/);
    const stale = await loadGithubSnapshot({
      owner: "kamod",
      repo: "example",
      cacheDir,
      network: false,
      stale: "use",
      now: Date.parse("2026-12-20T00:00:00Z"),
    });
    expect(stale.stale).toBe(true);
  });
});
