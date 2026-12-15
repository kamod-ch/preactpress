import type { Ref } from "preact";
import { useEffect, useId, useState } from "preact/hooks";
import type { SearchHit } from "../searchScore.js";
import type { SearchIndexStatus } from "../useSiteSearch.js";
import { withBase } from "../../shared/url.js";
import type { ResolvedThemeLabels } from "../../shared/themeLabels.js";

function highlight(text: string, query: string) {
  const needle = query.trim();
  if (!needle) return text;
  const lower = text.toLowerCase();
  const target = needle.toLowerCase();
  const parts = [];
  let cursor = 0;
  while (cursor < text.length) {
    const at = lower.indexOf(target, cursor);
    if (at < 0) {
      parts.push(text.slice(cursor));
      break;
    }
    if (at > cursor) parts.push(text.slice(cursor, at));
    parts.push(<mark>{text.slice(at, at + target.length)}</mark>);
    cursor = at + target.length;
  }
  return parts;
}

export function SiteSearch({
  base,
  labels,
  query,
  hits,
  status,
  onQuery,
  onActivate,
  onRetry,
  onEscape,
  inputRef,
}: {
  base: string;
  labels: ResolvedThemeLabels;
  query: string;
  hits: SearchHit[];
  status: SearchIndexStatus;
  onQuery: (value: string) => void;
  onActivate: () => void;
  onRetry: () => void;
  onEscape?: () => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const listId = useId();
  const [active, setActive] = useState(0);
  const normalized = query.trim();
  const shown = normalized.length > 0 && status === "ready";

  useEffect(() => {
    setActive(0);
  }, [query, hits.length]);

  const openHit = (hit: SearchHit | undefined) => {
    if (!hit) return;
    const href = withBase(base, hit.hash ? `${hit.route}#${hit.hash}` : hit.route);
    window.location.assign(href);
  };

  return (
    <div class="pp-search">
      <label>
        <span>{labels.search}</span>
        <input
          ref={inputRef}
          type="search"
          aria-expanded={shown && hits.length > 0}
          aria-controls={listId}
          aria-activedescendant={shown && hits[active] ? `${listId}-${active}` : undefined}
          value={query}
          placeholder={labels.filterPages}
          onFocus={() => onActivate()}
          onInput={(event) => {
            onActivate();
            onQuery((event.currentTarget as HTMLInputElement).value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && hits.length) {
              event.preventDefault();
              setActive((index) => (index + 1) % hits.length);
            } else if (event.key === "ArrowUp" && hits.length) {
              event.preventDefault();
              setActive((index) => (index - 1 + hits.length) % hits.length);
            } else if (event.key === "Enter" && shown && hits[active]) {
              event.preventDefault();
              openHit(hits[active]);
            } else if (event.key === "Escape") {
              event.preventDefault();
              onQuery("");
              const field = event.currentTarget as HTMLInputElement;
              field.blur();
              onEscape?.();
            }
          }}
        />
      </label>
      {shown && hits.length > 0 ? (
        <div id={listId} class="pp-search-results" role="listbox" aria-label={labels.searchResults}>
          {hits.map((hit, index) => (
            <a
              key={hit.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              href={withBase(base, hit.hash ? `${hit.route}#${hit.hash}` : hit.route)}
              onMouseMove={() => setActive(index)}
            >
              <span>{highlight(hit.title, query)}</span>
              {hit.description ? <small>{highlight(hit.description, query)}</small> : null}
            </a>
          ))}
        </div>
      ) : null}
      {normalized && status === "loading" ? <p role="status">{labels.searchLoading}</p> : null}
      {normalized && status === "ready" && hits.length === 0 ? (
        <p role="status">{labels.searchResults}: 0</p>
      ) : null}
      {normalized && status === "error" ? (
        <p role="status">
          {labels.searchError}{" "}
          <button type="button" onClick={() => onRetry()}>
            {labels.searchRetry}
          </button>
        </p>
      ) : null}
    </div>
  );
}
