import { useEffect, useState } from "preact/hooks";
import { publicUrl } from "../shared/url.js";
import { selectSearchHits, type SearchEntry, type SearchHit } from "./searchScore.js";
import { rankSearchHits } from "./searchWorkerClient.js";

export type { SearchEntry, SearchHit } from "./searchScore.js";

export type SearchIndexStatus = "idle" | "loading" | "ready" | "error";

export interface SiteSearchState {
  hits: SearchHit[];
  status: SearchIndexStatus;
  retry: () => void;
}

interface SearchScope {
  locale?: string;
  version?: string;
  workspace?: string;
}

interface SearchShard {
  locale?: string;
  version?: string;
  workspace?: string;
  file: string;
}

interface SearchManifest {
  version: 1;
  shards: SearchShard[];
}

const settled = new Map<string, SearchEntry[]>();
const inflight = new Map<string, Promise<SearchEntry[]>>();
const manifests = new Map<string, Promise<SearchEntry[] | SearchManifest>>();

export function searchScopeKey(
  base: string,
  locale?: string,
  version?: string,
  workspace?: string,
): string {
  return `${base}\n${locale ?? ""}\n${version ?? ""}\n${workspace ?? ""}`;
}

export function resetSearchIndexCache(): void {
  settled.clear();
  inflight.clear();
  manifests.clear();
}

export function invalidateSearchIndex(key: string): void {
  settled.delete(key);
  inflight.delete(key);
}

function isManifest(value: unknown): value is SearchManifest {
  if (!value || typeof value !== "object") return false;
  const manifest = value as SearchManifest;
  return manifest.version === 1 && Array.isArray(manifest.shards);
}

async function readJson(url: string): Promise<unknown> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`search index ${response.status}`);
  return response.json();
}

function manifestFor(url: string): Promise<SearchEntry[] | SearchManifest> {
  let pending = manifests.get(url);
  if (!pending) {
    pending = readJson(url).then((data) => {
      if (Array.isArray(data) || isManifest(data)) return data;
      throw new Error("search index format");
    });
    pending.catch(() => {
      manifests.delete(url);
    });
    manifests.set(url, pending);
  }
  return pending;
}

function matchingShard(manifest: SearchManifest, scope: SearchScope): SearchShard | undefined {
  return manifest.shards.find(
    (shard) =>
      (shard.locale ?? "") === (scope.locale ?? "") &&
      (shard.version ?? "") === (scope.version ?? "") &&
      (shard.workspace ?? "") === (scope.workspace ?? ""),
  );
}

export function loadSearchIndex(base: string, scope: SearchScope = {}): Promise<SearchEntry[]> {
  const key = searchScopeKey(base, scope.locale, scope.version, scope.workspace);
  const cached = settled.get(key);
  if (cached) return Promise.resolve(cached);
  let pending = inflight.get(key);
  if (!pending) {
    const indexUrl = publicUrl(base, "preactpress-search.json");
    pending = manifestFor(indexUrl)
      .then(async (data) => {
        if (Array.isArray(data)) return data as SearchEntry[];
        const shard = matchingShard(data, scope);
        if (!shard) throw new Error("search shard missing");
        const shardData = await readJson(publicUrl(base, shard.file));
        if (!Array.isArray(shardData)) throw new Error("search shard format");
        return shardData as SearchEntry[];
      })
      .then((entries) => {
        settled.set(key, entries);
        inflight.delete(key);
        return entries;
      })
      .catch((error: unknown) => {
        inflight.delete(key);
        throw error;
      });
    inflight.set(key, pending);
  }
  return pending;
}

export function useSiteSearch(
  base: string,
  query: string,
  locale?: string,
  version?: string,
  workspace?: string,
  enabled = false,
  useWorker = false,
): SiteSearchState {
  const [entries, setEntries] = useState<SearchEntry[]>([]);
  const [status, setStatus] = useState<SearchIndexStatus>("idle");
  const [attempt, setAttempt] = useState(0);
  const [workerHits, setWorkerHits] = useState<SearchHit[]>([]);
  const key = searchScopeKey(base, locale, version, workspace);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setEntries([]);
    setStatus("loading");
    loadSearchIndex(base, { locale, version, workspace })
      .then((next) => {
        if (!active) return;
        setEntries(next);
        setStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setEntries([]);
        setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [enabled, key, attempt, base, locale, version, workspace]);

  useEffect(() => {
    if (!enabled || !useWorker) return;
    let active = true;
    rankSearchHits(entries, query, locale, version, workspace, true).then((hits) => {
      if (!active || !hits) return;
      setWorkerHits(hits);
    });
    return () => {
      active = false;
    };
  }, [enabled, useWorker, entries, query, locale, version, workspace]);

  return {
    hits: useWorker ? workerHits : selectSearchHits(entries, query, locale, version, workspace),
    status: enabled ? status : "idle",
    retry: () => {
      invalidateSearchIndex(key);
      manifests.clear();
      setAttempt((value) => value + 1);
    },
  };
}
