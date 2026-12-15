import type { ComponentExchangeEntry } from "@preactpress/plugin-component-reference/exchange";
import type { ResolvedToken } from "@preactpress/plugin-design-manifest";
import { buildExplorerTsx, initialControlState, type ExplorerDemo } from "./state.js";

export interface ExplorerTokenView {
  id: string;
  mode?: string;
  value?: string;
  cssVariable?: string;
  chain: string[];
  source?: string;
  missing: boolean;
  cycle: boolean;
}

export interface ExplorerModel {
  id: string;
  title: string;
  importSource: string;
  exportName: string;
  controls: ExplorerDemo["controls"];
  preview?: ExplorerDemo["preview"];
  dialog?: boolean;
  tokens: ExplorerTokenView[];
  themes: string[];
  states: string[];
  a11y?: ExplorerDemo["a11y"];
  a11yStatus: "documented" | "missing";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\r\n", "&#10;")
    .replaceAll("\n", "&#10;");
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "component"
  );
}

export function tablePropId(componentId: string, propName: string, used: Set<string>): string {
  const base = `explorer-${slug(componentId)}-prop-${slug(propName)}`;
  let id = base;
  let count = 2;
  while (used.has(id)) {
    id = `${base}-${count}`;
    count += 1;
  }
  used.add(id);
  return id;
}

function staticControl(demoId: string, control: ExplorerDemo["controls"][number]): string {
  const id = `pp-explorer-${slug(demoId)}-${slug(control.name)}`;
  if (control.kind === "boolean") {
    return `<label for="${id}">${escapeHtml(control.name)}</label><select id="${id}" name="${escapeHtml(control.name)}"><option value="">omit</option><option value="true">true</option><option value="false">false</option></select>`;
  }
  if (control.kind === "union") {
    const options = (control.options ?? [])
      .map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`)
      .join("");
    return `<label for="${id}">${escapeHtml(control.name)}</label><select id="${id}" name="${escapeHtml(control.name)}"><option value="">omit</option>${options}</select>`;
  }
  const type = control.kind === "number" ? "number" : "text";
  return `<label for="${id}">${escapeHtml(control.name)}</label><input id="${id}" name="${escapeHtml(control.name)}" type="${type}" value="${escapeHtml(control.defaultValue ?? "")}" />`;
}

export function renderExplorerHtml(options: {
  demo?: ExplorerDemo;
  entry?: ComponentExchangeEntry;
  tokens?: ResolvedToken[];
  themes?: string[];
  states?: string[];
  a11yStatus?: "documented" | "missing";
  a11y?: ExplorerDemo["a11y"];
  error?: "unknown" | "unregistered";
  requestedId?: string;
  usedIds?: Set<string>;
}): string {
  if (!options.demo) {
    const id = options.requestedId ?? "";
    const message =
      options.error === "unregistered"
        ? "No components are registered for the explorer."
        : `Unknown component id "${id}". Add it to the explorer allowlist.`;
    return `<section class="pp-explorer pp-explorer-error" role="alert"><h2>Component explorer</h2><p>${escapeHtml(message)}</p></section>`;
  }

  const demo = options.demo;
  const title = demo.title ?? demo.exportName;
  const used = options.usedIds ?? new Set<string>();
  const entry = options.entry;
  const props = entry?.props ?? [];
  const rows = props
    .map((prop) => {
      const propId = tablePropId(demo.id, prop.name, used);
      const incomplete = prop.incomplete?.length
        ? ` <span class="pp-explorer-incomplete">${escapeHtml(prop.incomplete.join(", "))}</span>`
        : "";
      const conflict = prop.typeConflict
        ? ` <span class="pp-explorer-conflict">Type conflict: extracted ${escapeHtml(prop.typeConflict.extracted)}; documented ${escapeHtml(prop.typeConflict.override)}.</span>`
        : "";
      return `<tr id="${escapeHtml(propId)}"><th scope="row">${escapeHtml(prop.name)}</th><td><code>${escapeHtml(prop.type)}</code>${conflict}</td><td>${prop.required ? "yes" : "no"}</td><td>${escapeHtml(prop.defaultValue ?? "")}</td><td>${escapeHtml(prop.description ?? "")}${incomplete}</td></tr>`;
    })
    .join("");
  const state = initialControlState(demo.controls);
  const tsx = buildExplorerTsx(demo, state);
  const a11yHint = options.a11y ?? demo.a11y;
  const model: ExplorerModel = {
    id: demo.id,
    title,
    importSource: demo.importSource,
    exportName: demo.exportName,
    controls: demo.controls,
    preview: demo.preview,
    dialog: demo.dialog,
    tokens: (options.tokens ?? []).map((token) => ({
      id: token.id,
      mode: token.mode,
      value: token.value,
      cssVariable: token.cssVariable,
      chain: token.chain,
      source: token.source,
      missing: token.missing,
      cycle: token.cycle,
    })),
    themes: options.themes?.length ? options.themes : ["light", "dark"],
    states: options.states?.length ? options.states : ["normal", "focus", "disabled"],
    a11y: a11yHint,
    a11yStatus: options.a11yStatus ?? (a11yHint ? "documented" : "missing"),
  };
  const a11y = a11yHint
    ? `<dl class="pp-explorer-a11y">${[
        ["Keyboard", a11yHint.keyboard],
        ["ARIA", a11yHint.aria],
        ["Focus", a11yHint.focus],
        ["Slots", a11yHint.slots],
      ]
        .filter((item): item is [string, string] => Boolean(item[1]))
        .map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`)
        .join("")}</dl>`
    : `<p class="pp-explorer-a11y pp-explorer-missing">Accessibility hints are missing for ${escapeHtml(title)}.</p>`;
  const tokenRows = model.tokens
    .map(
      (token) =>
        `<li><code>${escapeHtml(token.id)}</code> ${token.cssVariable ? `<code>${escapeHtml(token.cssVariable)}</code>` : ""} ${token.missing ? "missing" : escapeHtml(token.value ?? "")} <span class="pp-explorer-chain">${escapeHtml(token.chain.join(" → "))}</span> ${token.source ? `<span class="pp-explorer-source-name">${escapeHtml(token.source)}</span>` : ""}</li>`,
    )
    .join("");
  const sectionId = `component-${slug(demo.id)}`;
  return [
    `<section class="pp-explorer" data-pp-explorer="${escapeHtml(demo.id)}" id="${sectionId}" aria-label="${escapeHtml(title)}">`,
    `<h2 class="pp-explorer-title">${escapeHtml(title)}</h2>`,
    `<p class="pp-explorer-import"><code>${escapeHtml(`import { ${demo.exportName} } from "${demo.importSource}";`)}</code></p>`,
    `<div class="pp-explorer-stage" data-theme="light" data-state="normal">${demo.exampleHtml}</div>`,
    `<div role="tablist" aria-label="${escapeHtml(title)} details">`,
    `<a role="tab" href="#${sectionId}-preview">Preview</a>`,
    `<a role="tab" href="#${sectionId}-props">Props</a>`,
    `<a role="tab" href="#${sectionId}-source">Source</a>`,
    `<a role="tab" href="#${sectionId}-tokens">Tokens</a>`,
    `</div>`,
    `<div id="${sectionId}-preview" class="pp-explorer-mount" data-pp-explorer-mount>`,
    `<form class="pp-explorer-controls">${demo.controls.map((control) => staticControl(demo.id, control)).join("")}</form>`,
    `<button type="button">Copy example</button>`,
    `<button type="button">Reset</button>`,
    `<button type="button">Light theme</button>`,
    `<button type="button">Dark theme</button>`,
    `<button type="button">State normal</button>`,
    `<button type="button">State focus</button>`,
    `<button type="button">State disabled</button>`,
    `<label><input type="checkbox" /> Hide default props</label>`,
    `</div>`,
    `<p class="pp-explorer-tsx" data-pp-explorer-tsx><code>${escapeHtml(tsx)}</code></p>`,
    `<textarea data-pp-explorer-playground aria-label="${escapeHtml(title)} playground handoff">${escapeHtml(tsx)}</textarea>`,
    `<p class="pp-explorer-playground-note">Editing the playground does not change these controls.</p>`,
    `<div id="${sectionId}-props"><table class="pp-explorer-props"><thead><tr><th>Prop</th><th>Type</th><th>Required</th><th>Default</th><th>Description</th></tr></thead><tbody>${rows}</tbody></table></div>`,
    `<pre id="${sectionId}-source" class="pp-explorer-source"><code>${escapeHtml(demo.source)}</code></pre>`,
    `<div id="${sectionId}-tokens"><ul class="pp-explorer-tokens">${tokenRows}</ul>${a11y}<p class="pp-explorer-contrast" data-pp-explorer-contrast></p></div>`,
    `<script type="application/json" class="pp-explorer-model">${JSON.stringify(model).replaceAll("<", "\\u003c")}</script>`,
    `</section>`,
  ]
    .join("")
    .replace(/[ \t]*\n+[ \t]*/g, "");
}
