import fs from "node:fs/promises";
import path from "node:path";
import { claimManagedOutput, type BuildResult, type PluginContext } from "@kamod-ch/preactpress";

export interface PrintPage {
  route: string;
  title: string;
  html: string;
  draft?: boolean;
  unreleased?: boolean;
  anchors?: string[];
}

export interface PrintDocumentInput {
  title: string;
  lang: string;
  version?: string;
  pages: PrintPage[];
}

const INTERACTIVE =
  /<(?:div|preactpress-playground)\b[^>]*(?:pp-playground|playground)[^>]*>[\s\S]*?<\/(?:div|preactpress-playground)>/gi;

export function staticExample(html: string): string {
  return html.replace(INTERACTIVE, "<p>Interactive example omitted from the PDF.</p>");
}

export function pagesInSidebarOrder(order: string[], pages: PrintPage[]): PrintPage[] {
  const byRoute = new Map(pages.map((page) => [page.route, page]));
  const ordered: PrintPage[] = [];
  for (const route of order) {
    const page = byRoute.get(route);
    if (page) ordered.push(page);
  }
  for (const page of pages) {
    if (!order.includes(page.route)) ordered.push(page);
  }
  return ordered.filter((page) => !page.draft && !page.unreleased);
}

function anchorId(route: string): string {
  return route.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-") || "index";
}

export function buildPrintHtml(input: PrintDocumentInput): string {
  const pages = input.pages.filter((page) => !page.draft && !page.unreleased);
  const toc = pages
    .map((page) => `<li><a href="#${anchorId(page.route)}">${escapeHtml(page.title)}</a></li>`)
    .join("");
  const body = pages
    .map((page, index) => {
      const anchors = (page.anchors ?? [])
        .map((anchor) => `<span id="${escapeHtml(anchor)}"></span>`)
        .join("");
      return `<section class="pp-print-page" id="${anchorId(page.route)}"><h1>${escapeHtml(page.title)}</h1>${anchors}${staticExample(page.html)}<p class="pp-print-number">${index + 1}</p></section>`;
    })
    .join("");
  return `<!doctype html><html lang="${escapeHtml(input.lang)}"><head><meta charset="utf-8"><title>${escapeHtml(input.title)}</title><style>
    @page { margin: 18mm; }
    body { font: 16px/1.5 sans-serif; margin: 0; }
    .pp-sidebar, .pp-nav { display: none; }
    .pp-print-toc { break-after: page; }
    .pp-print-page { break-after: page; }
    pre, table { break-inside: avoid; }
    .pp-print-number { text-align: right; }
    a { color: inherit; }
  </style></head><body><header><p>${escapeHtml(input.title)}${input.version ? ` · ${escapeHtml(input.version)}` : ""}</p></header><nav class="pp-print-toc"><ol>${toc}</ol></nav>${body}</body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}

export interface PdfLauncher {
  pdf: (html: string) => Promise<Buffer>;
  screenshot?: (html: string, section: number) => Promise<Buffer>;
  close?: () => Promise<void>;
}

export async function renderHandbook(
  input: PrintDocumentInput,
  launcher?: PdfLauncher,
): Promise<{ html: string; pdf?: Buffer; pages: Buffer[] }> {
  const html = buildPrintHtml(input);
  if (!launcher) return { html, pages: [] };
  const pdf = await launcher.pdf(html);
  const pages: Buffer[] = [];
  if (launcher.screenshot) {
    const count = input.pages.filter((page) => !page.draft && !page.unreleased).length;
    for (const index of [0, Math.floor((count - 1) / 2), Math.max(count - 1, 0)]) {
      pages.push(await launcher.screenshot(html, index));
    }
  }
  await launcher.close?.();
  return { html, pdf, pages };
}

export async function loadPlaywrightLauncher(): Promise<PdfLauncher> {
  const load = new Function("return import('playwright')") as () => Promise<{
    chromium: {
      launch: () => Promise<{
        newPage: () => Promise<{
          setContent: (html: string) => Promise<void>;
          pdf: () => Promise<Uint8Array>;
          locator: (selector: string) => {
            nth: (index: number) => { screenshot: () => Promise<Uint8Array> };
          };
        }>;
        close: () => Promise<void>;
      }>;
    };
  }>;
  let imported: Awaited<ReturnType<typeof load>>;
  try {
    imported = await load();
  } catch {
    throw new Error(
      "PDF export needs a local Playwright Chromium install. A normal site build does not require it.",
    );
  }
  const browser = await imported.chromium.launch();
  return {
    async pdf(html) {
      const page = await browser.newPage();
      await page.setContent(html);
      return Buffer.from(await page.pdf());
    },
    async screenshot(html, section) {
      const page = await browser.newPage();
      await page.setContent(html);
      return Buffer.from(await page.locator(".pp-print-page").nth(section).screenshot());
    },
    close: () => browser.close(),
  };
}

export function pdfPlugin(options: { title?: string; version?: string; pdf?: boolean } = {}) {
  return {
    name: "preactpress:pdf",
    cacheKey: JSON.stringify({
      title: options.title ?? "",
      version: options.version ?? "",
      pdf: options.pdf === true,
    }),
    async buildEnd(result: BuildResult, context: PluginContext) {
      const lang = context.config.site.lang || "en";
      const printable = result.pages
        .filter((entry) => entry.page.meta.draft !== true && entry.page.meta.unreleased !== true)
        .map((entry) => ({
          route: entry.route,
          title: entry.page.title ?? entry.route,
          html: entry.page.kind === "markdown" ? entry.page.html : "",
        }));
      const html = buildPrintHtml({
        title: options.title ?? context.config.site.title,
        lang,
        version: options.version,
        pages: printable,
      });
      const relative = options.version
        ? `print/${options.version}/${lang}.html`
        : `print/${lang}.html`;
      await fs.mkdir(path.dirname(path.join(context.outDir, relative)), { recursive: true });
      await fs.writeFile(path.join(context.outDir, relative), html);
      claimManagedOutput(context.config, relative, html, "preactpress:pdf");
      if (options.pdf !== true) return;
      const launcher = await loadPlaywrightLauncher();
      try {
        const pdf = await launcher.pdf(html);
        const pdfRelative = relative.replace(/\.html$/, ".pdf");
        await fs.writeFile(path.join(context.outDir, pdfRelative), pdf);
        claimManagedOutput(context.config, pdfRelative, pdf, "preactpress:pdf");
      } finally {
        await launcher.close?.();
      }
    },
  };
}
