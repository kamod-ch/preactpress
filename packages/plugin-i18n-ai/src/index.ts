import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

export interface Section {
  id: string;
  heading: string;
  body: string;
  hash: string;
}

export interface GlossaryEntry {
  source: string;
  target: string;
  note?: string;
}

const FRONTMATTER = /^---[\s\S]*?---/;
const CODE = /```[\s\S]*?```|`[^`\n]+`/g;
const LINK = /\[[^\]]+\]\([^)]+\)/g;
const MDX = /<\/?[A-Z][^>\n]*>|\{[^}\n]+\}/g;

export function sectionId(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, "-")
    .replace(/^-|-$/g, "");
}

export function hashText(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

export function splitSections(markdown: string): Section[] {
  const body = markdown.replace(/^---[\s\S]*?---\n?/, "");
  const parts = body.split(/^(?=#{1,3} )/m).filter((part) => part.trim());
  return parts.map((part) => {
    const heading = part.match(/^#{1,3} (.+)$/m)?.[1]?.trim() ?? "page";
    const text = part.replace(/^#{1,3} .+\n?/, "").trim();
    return { id: sectionId(heading), heading, body: text, hash: hashText(text) };
  });
}

export function protectText(
  text: string,
  glossary: GlossaryEntry[] = [],
): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  const keep = (match: string) => {
    const token = `@@${tokens.length}@@`;
    tokens.push(match);
    return token;
  };
  let next = text
    .replace(FRONTMATTER, keep)
    .replace(CODE, keep)
    .replace(LINK, keep)
    .replace(MDX, keep);
  for (const entry of glossary) {
    next = next.replaceAll(entry.source, keep(entry.source));
  }
  return { text: next, tokens };
}

export function restoreText(text: string, tokens: string[]): string {
  return text.replace(/@@(\d+)@@/g, (_match, index: string) => tokens[Number(index)] ?? "");
}

export interface LocaleDiff {
  missing: Section[];
  changed: Array<{ id: string; before: string; after: string }>;
  moved: Array<{ id: string; from: number; to: number }>;
  unchanged: string[];
  unclear: string[];
}

export function diffSections(
  source: Section[],
  target: Section[],
  glossary: GlossaryEntry[] = [],
): LocaleDiff {
  const targetById = new Map(target.map((section, index) => [section.id, { section, index }]));
  const diff: LocaleDiff = { missing: [], changed: [], moved: [], unchanged: [], unclear: [] };
  source.forEach((section, index) => {
    const found = targetById.get(section.id);
    if (!found) {
      diff.missing.push(section);
      return;
    }
    if (found.index !== index) diff.moved.push({ id: section.id, from: index, to: found.index });
    if (found.section.hash === section.hash) diff.unchanged.push(section.id);
    else diff.changed.push({ id: section.id, before: section.hash, after: found.section.hash });
  });
  for (const entry of glossary) {
    if (!entry.target) diff.unclear.push(entry.source);
  }
  return diff;
}

export function isReviewed(markdown: string): boolean {
  return /^---[\s\S]*?i18n:\s*reviewed[\s\S]*?---/.test(markdown);
}

export interface DraftSuggestion {
  locale: string;
  route: string;
  markdown: string;
  review: string;
}

export function suggestTranslation(input: {
  route: string;
  locale: string;
  source: string;
  existing?: string;
  glossary?: GlossaryEntry[];
  translate: (text: string) => string;
}): DraftSuggestion | undefined {
  if (input.existing && isReviewed(input.existing)) return undefined;
  const glossary = input.glossary ?? [];
  const protectedSource = protectText(input.source, glossary);
  const translated = restoreText(input.translate(protectedSource.text), protectedSource.tokens);
  const review = renderReview(
    diffSections(splitSections(input.source), splitSections(input.existing ?? ""), glossary),
  );
  return {
    locale: input.locale,
    route: input.route,
    markdown: `---\ndraft: true\ni18nStatus: suggestion\n---\n\n${translated.trim()}\n`,
    review,
  };
}

export function renderReview(diff: LocaleDiff): string {
  const lines = ["| id | status | source hash | target hash |", "| --- | --- | --- | --- |"];
  for (const id of diff.unchanged) lines.push(`| ${id} | unchanged |  |  |`);
  for (const change of diff.changed)
    lines.push(`| ${change.id} | changed | ${change.before} | ${change.after} |`);
  for (const section of diff.missing)
    lines.push(`| ${section.id} | missing | ${section.hash} |  |`);
  for (const move of diff.moved) lines.push(`| ${move.id} | moved | ${move.from} | ${move.to} |`);
  for (const term of diff.unclear) lines.push(`| ${term} | unclear |  |  |`);
  return lines.join("\n");
}

export async function writeDraft(root: string, draft: DraftSuggestion): Promise<string> {
  const relative = path.join(
    ".preactpress",
    "i18n-drafts",
    draft.locale,
    `${draft.route.replace(/^\/+|\/+$/g, "") || "index"}.md`,
  );
  const absolute = path.join(root, relative);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, draft.markdown);
  await fs.writeFile(absolute.replace(/\.md$/, ".review.md"), draft.review);
  return relative;
}

export function draftIsExcluded(relativePath: string): boolean {
  return (
    relativePath.includes(`${path.sep}.preactpress${path.sep}i18n-drafts${path.sep}`) ||
    relativePath.includes(".preactpress/i18n-drafts/")
  );
}

export function i18nAiPlugin() {
  return { name: "preactpress:i18n-ai", cacheKey: "local-preview" };
}
