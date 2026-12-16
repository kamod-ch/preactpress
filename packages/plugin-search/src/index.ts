export interface SearchDocument {
  id: string;
  route: string;
  title: string;
  text: string;
  section?: string;
  tags?: string[];
}

export interface SearchQuery {
  text: string;
  signal?: AbortSignal;
  filter?: { tags?: string[] };
}

export interface ProviderHit {
  id: string;
  route: string;
  title: string;
  href: string;
  score: number;
}

export interface SearchProvider {
  name: string;
  search(query: SearchQuery, entries: SearchDocument[]): Promise<ProviderHit[]>;
}

export type SearchStatus = "idle" | "loading" | "ready" | "error";

function hrefFor(entry: SearchDocument): string {
  return entry.section ? `${entry.route}#${entry.section}` : entry.route;
}

function assertActive(signal: AbortSignal | undefined): void {
  if (!signal?.aborted) return;
  const error = new Error("The search was aborted.");
  error.name = "AbortError";
  throw error;
}

export function localSearchProvider(): SearchProvider {
  return {
    name: "local",
    async search(query, entries) {
      assertActive(query.signal);
      const text = query.text.trim().toLowerCase();
      if (!text) return [];
      const tags = query.filter?.tags;
      const hits: ProviderHit[] = [];
      for (const entry of entries) {
        if (tags?.length && !tags.every((tag) => entry.tags?.includes(tag))) continue;
        const title = entry.title.toLowerCase();
        let score = 0;
        if (title === text) score = 100;
        else if (title.includes(text)) score = 40;
        else if (entry.text.toLowerCase().includes(text)) score = 10;
        if (score === 0) continue;
        hits.push({
          id: entry.id,
          route: entry.route,
          title: entry.title,
          href: hrefFor(entry),
          score,
        });
      }
      return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    },
  };
}

export function cosine(left: number[], right: number[]): number {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    dot += (left[index] ?? 0) * (right[index] ?? 0);
    leftNorm += (left[index] ?? 0) ** 2;
    rightNorm += (right[index] ?? 0) ** 2;
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

export interface SemanticOptions {
  /** Off unless a site has measured a real improvement. Fixture scores are not that measurement. */
  enabled?: boolean;
  embed?: (text: string) => number[];
  vectors?: Record<string, number[]>;
  model?: string;
}

export function semanticSearchProvider(options: SemanticOptions = {}): SearchProvider {
  return {
    name: "semantic",
    async search(query, entries) {
      assertActive(query.signal);
      if (options.enabled !== true) return [];
      const embed = options.embed;
      if (!embed) throw new Error("Semantic search needs a local embed function.");
      const queryVector = embed(query.text);
      const hits: ProviderHit[] = [];
      for (const entry of entries) {
        const vector = options.vectors?.[entry.id] ?? embed(`${entry.title}\n${entry.text}`);
        const score = cosine(queryVector, vector);
        if (score <= 0) continue;
        hits.push({
          id: entry.id,
          route: entry.route,
          title: entry.title,
          href: hrefFor(entry),
          score,
        });
      }
      return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    },
  };
}

/** Exact lexical matches stay ahead of semantic neighbors. */
export function combineHits(lexical: ProviderHit[], semantic: ProviderHit[]): ProviderHit[] {
  const byId = new Map<string, ProviderHit>();
  for (const hit of lexical) byId.set(hit.id, { ...hit });
  for (const hit of semantic) {
    const existing = byId.get(hit.id);
    if (existing) existing.score += hit.score * 0.25;
    else byId.set(hit.id, { ...hit, score: hit.score * 0.25 });
  }
  return [...byId.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function createSearchSession(provider: SearchProvider, entries: SearchDocument[]) {
  let status: SearchStatus = "idle";
  return {
    get status() {
      return status;
    },
    async search(query: SearchQuery) {
      status = "loading";
      try {
        const hits = await provider.search(query, entries);
        status = "ready";
        return hits;
      } catch (error) {
        status = "error";
        throw error;
      }
    },
  };
}

export interface SearchPluginOptions {
  semantic?: SemanticOptions;
}

/** Optional adapter. Built-in local search and Algolia stay in PreactPress core. */
export function searchPlugin(options: SearchPluginOptions = {}) {
  return {
    name: "preactpress:search",
    cacheKey: JSON.stringify({
      semantic: options.semantic?.enabled === true,
      model: options.semantic?.model ?? "",
    }),
    providers: {
      local: localSearchProvider(),
      semantic: semanticSearchProvider(options.semantic),
    },
  };
}
