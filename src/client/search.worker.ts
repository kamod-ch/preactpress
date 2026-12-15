import { selectSearchHits, type SearchEntry, type SearchHit } from "./searchScore.js";

export interface SearchWorkerRequest {
  id: number;
  entries: SearchEntry[];
  query: string;
  locale?: string;
  version?: string;
  workspace?: string;
}

export interface SearchWorkerResponse {
  id: number;
  hits: SearchHit[];
}

self.onmessage = (event: MessageEvent<SearchWorkerRequest>) => {
  const { id, entries, query, locale, version, workspace } = event.data;
  const hits = selectSearchHits(entries, query, locale, version, workspace);
  self.postMessage({ id, hits } satisfies SearchWorkerResponse);
};
