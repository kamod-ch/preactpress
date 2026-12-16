/** @jsx h */
import { h } from "preact";
import { useMemo, useState } from "preact/hooks";
import CopyableCommand from "./CopyableCommand.tsx";
import catalog from "../data/ecosystem-catalog.json";
import type {
  CatalogAvailabilityFilter,
  CatalogEntry,
  CatalogKindFilter,
  CatalogStatusFilter,
} from "../data/ecosystem.types.ts";
import "./ecosystem-gallery.css";

const entries = catalog.entries as CatalogEntry[];

const kindFilters: CatalogKindFilter[] = ["all", "plugin", "theme", "starter"];
const availabilityFilters: CatalogAvailabilityFilter[] = [
  "all",
  "official",
  "experimental",
  "external",
];
const statusFilters: CatalogStatusFilter[] = ["all", "published", "planned"];

const labels = {
  all: "All",
  plugin: "Plugins",
  theme: "Themes",
  starter: "Starters",
  official: "Official",
  experimental: "Experimental",
  external: "External",
  published: "Published",
  planned: "Planned",
};

function matchesSearch(query: string, item: CatalogEntry): boolean {
  if (!query) return true;
  return [item.name, item.package, item.summary, item.id, item.availability, item.status]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function CatalogLink({ href, children }: { href: string; children: string }) {
  const external = href.startsWith("https://");
  return (
    <a
      href={href}
      rel={external ? "noreferrer" : undefined}
      target={external ? "_blank" : undefined}
    >
      {children}
    </a>
  );
}

function FilterGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: T[];
  onChange: (next: T) => void;
}) {
  return (
    <div class="pp-eco-filters" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          class={`pp-eco-filter-btn${value === option ? " pp-eco-filter-btn-active" : ""}`}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {labels[option as keyof typeof labels]}
        </button>
      ))}
    </div>
  );
}

export default function EcosystemGallery() {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<CatalogKindFilter>("all");
  const [availability, setAvailability] = useState<CatalogAvailabilityFilter>("all");
  const [status, setStatus] = useState<CatalogStatusFilter>("all");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      if (availability !== "all" && item.availability !== availability) return false;
      if (status !== "all" && item.status !== status) return false;
      return matchesSearch(normalized, item);
    });
  }, [query, kind, availability, status]);

  return (
    <div class="pp-eco-gallery">
      <div class="pp-eco-toolbar">
        <label class="pp-visually-hidden" for="pp-eco-search">
          Search plugins, themes, and starters
        </label>
        <input
          id="pp-eco-search"
          class="pp-eco-search"
          type="search"
          placeholder="Search by name, package, or description"
          value={query}
          onInput={(event) => setQuery((event.currentTarget as HTMLInputElement).value)}
          autoComplete="off"
        />
        <FilterGroup label="Filter by kind" value={kind} options={kindFilters} onChange={setKind} />
        <FilterGroup
          label="Filter by availability"
          value={availability}
          options={availabilityFilters}
          onChange={setAvailability}
        />
        <FilterGroup
          label="Filter by status"
          value={status}
          options={statusFilters}
          onChange={setStatus}
        />
      </div>

      <p class="pp-eco-meta" aria-live="polite">
        Showing {filtered.length} of {entries.length} entries
      </p>

      <div class="pp-eco-grid">
        {filtered.length === 0 ? (
          <p class="pp-eco-empty">No entries match your filters.</p>
        ) : (
          filtered.map((item) => (
            <article class="pp-eco-card" id={item.id} key={item.id}>
              <div class="pp-eco-card-body">
                <div class="pp-eco-card-head">
                  <h3>
                    <a href={`#${item.id}`}>{item.name}</a>
                  </h3>
                  <span class={`pp-eco-badge pp-eco-badge-${item.availability}`}>
                    {item.availability}
                  </span>
                  <span class={`pp-eco-badge pp-eco-badge-${item.status}`}>{item.status}</span>
                </div>
                <p class="pp-eco-type">{labels[item.kind]}</p>
                <p>{item.summary}</p>
                <dl class="pp-eco-card-meta">
                  <div>
                    <dt>Package</dt>
                    <dd>
                      <code>{item.package}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>PreactPress</dt>
                    <dd>
                      <code>{item.coreVersions}</code>
                    </dd>
                  </div>
                </dl>
              </div>
              <div class="pp-eco-card-links">
                <CatalogLink href={item.documentation}>Documentation</CatalogLink>
                <CatalogLink href={item.example}>Example</CatalogLink>
                <CatalogLink href={item.source}>Source</CatalogLink>
                {item.preview ? <CatalogLink href={item.preview}>Theme preview</CatalogLink> : null}
              </div>
              {item.installable && item.install ? (
                <CopyableCommand command={item.install} />
              ) : item.status === "planned" ? (
                <p class="pp-eco-planned">Planned. Not installable, and not a published package.</p>
              ) : (
                <p class="pp-eco-planned">
                  Included with PreactPress. There is no separate package to install.
                </p>
              )}
            </article>
          ))
        )}
      </div>

      <section class="pp-eco-guidelines" aria-labelledby="ecosystem-guidelines">
        <h2 id="ecosystem-guidelines">Add an entry</h2>
        <p>
          The directory is generated from workspace <code>package.json</code> files and curated
          fields in <code>scripts/ecosystem-catalog.mjs</code>. Catalog cards do not load
          third-party scripts.
        </p>
        <ol>
          <li>
            Add a public package under <code>packages/</code> with{" "}
            <code>peerDependencies["@kamod-ch/preactpress"]</code>, or add a planned entry with{" "}
            <code>installable: false</code>.
          </li>
          <li>
            Set <code>id</code>, <code>documentation</code>, <code>example</code>, and{" "}
            <code>availability</code> (<code>official</code>, <code>external</code>, or{" "}
            <code>experimental</code>).
          </li>
          <li>
            Documentation and example links are a site path that exists under{" "}
            <code>templates/docs</code>, or an <code>https://</code> URL. <code>javascript:</code>{" "}
            URLs are rejected.
          </li>
          <li>
            Run <code>node ./scripts/ecosystem-catalog.mjs</code>.{" "}
            <code>node ./scripts/ecosystem-catalog.mjs --check</code> fails when the JSON is stale,
            an id is duplicated, or a publishable plugin is missing.
          </li>
        </ol>
      </section>
    </div>
  );
}
