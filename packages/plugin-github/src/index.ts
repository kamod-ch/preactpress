import fs from "node:fs/promises";
import path from "node:path";
import { claimManagedOutput, type PluginContext } from "@kamod-ch/preactpress";

export interface GithubRelease {
  name: string;
  tag: string;
  url: string;
  publishedAt?: string;
}
export interface GithubIssue {
  number: number;
  title: string;
  url: string;
  kind: "issue" | "pull";
}
export interface GithubSnapshot {
  releases: GithubRelease[];
  contributors: Array<{ login: string; url: string }>;
  issues: GithubIssue[];
  stale: boolean;
  fetchedAt?: string;
}

interface CacheRecord {
  fetchedAt: string;
  etag?: string;
  payload: GithubSnapshot;
}

export class GithubStatusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = status === 429 ? "GithubRateLimitError" : "GithubAccessError";
  }
}

function escapeText(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}

export function renderGithubHtml(snapshot: GithubSnapshot): string {
  const releases = snapshot.releases
    .map(
      (release) => `<li><a href="${escapeText(release.url)}">${escapeText(release.name)}</a></li>`,
    )
    .join("");
  const issues = snapshot.issues
    .map(
      (issue) =>
        `<li>${issue.kind}: <a href="${escapeText(issue.url)}">${escapeText(issue.title)}</a></li>`,
    )
    .join("");
  const people = snapshot.contributors
    .map((person) => `<li><a href="${escapeText(person.url)}">${escapeText(person.login)}</a></li>`)
    .join("");
  return `<section data-stale="${snapshot.stale}"><h2>Releases</h2><ul>${releases}</ul><h2>Issues</h2><ul>${issues}</ul><h2>Contributors</h2><ul>${people}</ul></section>`;
}

async function readCache(file: string): Promise<CacheRecord | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as CacheRecord;
  } catch {
    return undefined;
  }
}

async function githubJson(
  fetchImpl: typeof fetch,
  url: string,
  token: string | undefined,
  etag: string | undefined,
): Promise<{ status: number; etag?: string; body: unknown[] }> {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "preactpress-plugin-github",
  };
  if (token) headers.authorization = `Bearer ${token}`;
  if (etag) headers["if-none-match"] = etag;
  const response = await fetchImpl(url, { headers });
  if (response.status === 304) return { status: 304, etag, body: [] };
  if (response.status === 403 || response.status === 429) {
    throw new GithubStatusError(response.status, `GitHub returned ${response.status}`);
  }
  if (!response.ok)
    throw new GithubStatusError(response.status, `GitHub returned ${response.status}`);
  const body = (await response.json()) as unknown[];
  const next = response.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
  if (next) {
    const more = await githubJson(fetchImpl, next, token, undefined);
    return {
      status: 200,
      etag: response.headers.get("etag") ?? undefined,
      body: [...body, ...more.body],
    };
  }
  return { status: 200, etag: response.headers.get("etag") ?? undefined, body };
}

export async function loadGithubSnapshot(options: {
  owner: string;
  repo: string;
  cacheDir: string;
  fetchImpl?: typeof fetch;
  token?: string;
  now?: number;
  maxAgeMs?: number;
  stale?: "use" | "error";
  network?: boolean;
}): Promise<GithubSnapshot> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const cacheFile = path.join(options.cacheDir, "github-snapshot.json");
  const cached = await readCache(cacheFile);
  const now = options.now ?? Date.now();
  const maxAge = options.maxAgeMs ?? 24 * 60 * 60 * 1000;
  const fresh = cached ? now - Date.parse(cached.fetchedAt) <= maxAge : false;
  if (options.network === false) {
    if (!cached) throw new Error("GitHub data is unavailable offline and no snapshot is cached.");
    if (!fresh && options.stale === "error")
      throw new Error("The cached GitHub snapshot is stale.");
    return { ...cached.payload, stale: !fresh };
  }
  try {
    const base = `https://api.github.com/repos/${options.owner}/${options.repo}`;
    const releases = await githubJson(
      fetchImpl,
      `${base}/releases?per_page=100`,
      options.token,
      cached?.etag,
    );
    if (releases.status === 304 && cached)
      return { ...cached.payload, stale: false, fetchedAt: cached.fetchedAt };
    const issues = await githubJson(
      fetchImpl,
      `${base}/issues?state=open&per_page=100`,
      options.token,
      undefined,
    );
    const contributors = await githubJson(
      fetchImpl,
      `${base}/contributors?per_page=100`,
      options.token,
      undefined,
    );
    const snapshot: GithubSnapshot = {
      stale: false,
      fetchedAt: new Date(now).toISOString(),
      releases: releases.body.map((item) => {
        const release = item as {
          name?: string;
          tag_name?: string;
          html_url?: string;
          published_at?: string;
        };
        return {
          name: release.name || release.tag_name || "",
          tag: release.tag_name || "",
          url: release.html_url || "",
          publishedAt: release.published_at,
        };
      }),
      issues: issues.body.map((item) => {
        const issue = item as {
          number?: number;
          title?: string;
          html_url?: string;
          pull_request?: unknown;
        };
        return {
          number: issue.number ?? 0,
          title: issue.title || "",
          url: issue.html_url || "",
          kind: issue.pull_request ? "pull" : "issue",
        };
      }),
      contributors: contributors.body.map((item) => {
        const person = item as { login?: string; html_url?: string };
        return { login: person.login || "", url: person.html_url || "" };
      }),
    };
    await fs.mkdir(options.cacheDir, { recursive: true });
    const record: CacheRecord = {
      fetchedAt: snapshot.fetchedAt ?? new Date(now).toISOString(),
      etag: releases.etag,
      payload: snapshot,
    };
    await fs.writeFile(cacheFile, JSON.stringify(record));
    return snapshot;
  } catch (error) {
    if (cached && error instanceof TypeError) return { ...cached.payload, stale: true };
    if (
      cached &&
      options.stale !== "error" &&
      error instanceof GithubStatusError &&
      (error.status === 403 || error.status === 429)
    ) {
      return { ...cached.payload, stale: true };
    }
    throw error;
  }
}

export function githubPlugin(options: {
  owner: string;
  repo: string;
  token?: string;
  stale?: "use" | "error";
}) {
  const token = options.token ?? process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  return {
    name: "preactpress:github",
    cacheKey: `${options.owner}/${options.repo}`,
    async buildEnd(_result: unknown, context: PluginContext) {
      const snapshot = await loadGithubSnapshot({
        owner: options.owner,
        repo: options.repo,
        cacheDir: path.join(context.config.cacheDir, "github"),
        token,
        stale: options.stale,
      });
      const html = renderGithubHtml(snapshot);
      const json = JSON.stringify(snapshot);
      if (token && (html.includes(token) || json.includes(token))) {
        throw new Error("Refusing to write a GitHub token into the site output.");
      }
      await fs.mkdir(path.join(context.outDir, "github"), { recursive: true });
      await fs.writeFile(path.join(context.outDir, "github", "index.html"), html);
      await fs.writeFile(path.join(context.outDir, "github", "project.json"), json);
      claimManagedOutput(context.config, "github/index.html", html, "preactpress:github");
      claimManagedOutput(context.config, "github/project.json", json, "preactpress:github");
    },
  };
}
