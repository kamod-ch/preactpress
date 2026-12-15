import { selectSearchHits, type SearchEntry, type SearchHit } from "./searchScore.js";

interface RankRequest {
  id: number;
  entries: SearchEntry[];
  query: string;
  locale?: string;
  version?: string;
  workspace?: string;
}

let worker: Worker | undefined;
let latest = 0;

function workerFromUrl(): Worker {
  return new Worker(new URL("./search.worker.ts", import.meta.url), { type: "module" });
}

export function rankSearchHits(
  entries: SearchEntry[],
  query: string,
  locale?: string,
  version?: string,
  workspace?: string,
  useWorker = false,
): Promise<SearchHit[] | undefined> {
  const fallback = () => selectSearchHits(entries, query, locale, version, workspace);
  if (!useWorker || typeof Worker === "undefined") return Promise.resolve(fallback());
  const id = ++latest;
  return new Promise((resolve) => {
    try {
      worker ??= workerFromUrl();
    } catch {
      resolve(fallback());
      return;
    }
    const onMessage = (event: MessageEvent<{ id: number; hits: SearchHit[] }>) => {
      if (event.data.id !== id) return;
      worker?.removeEventListener("message", onMessage);
      resolve(id === latest ? event.data.hits : undefined);
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", () => resolve(fallback()), { once: true });
    const message: RankRequest = { id, entries, query, locale, version, workspace };
    worker.postMessage(message);
  });
}

export function resetSearchWorker(): void {
  worker?.terminate();
  worker = undefined;
  latest = 0;
}
