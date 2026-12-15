import type { AiCatalog, CatalogComponent } from "./aiCatalog.js";

export const AI_AUDIT_RULES = [
  "ai/links-valid",
  "ai/pages-exported",
  "ai/symbols-documented",
  "ai/components-complete",
  "ai/examples-present",
] as const;

export type AiAuditRuleId = (typeof AI_AUDIT_RULES)[number];

export interface AiAuditRuleResult {
  id: AiAuditRuleId;
  applicable: boolean;
  numerator: number;
  denominator: number;
  status: "pass" | "fail" | "not-applicable";
  details: string[];
}

export interface AiAuditReport {
  rules: AiAuditRuleResult[];
  failures: string[];
}

export interface AiAuditInput {
  pages: Array<{ route: string; markdown?: string }>;
  expectedRoutes: string[];
  catalog?: AiCatalog;
  /** Markdown or HTML already written for a route, used to confirm prop anchors. */
  pageText?: Record<string, string>;
  linkTargets?: string[];
  min?: Partial<Record<AiAuditRuleId, number>>;
}

function ratioStatus(
  applicable: boolean,
  numerator: number,
  denominator: number,
  min: number | undefined,
): AiAuditRuleResult["status"] {
  if (!applicable) return "not-applicable";
  const ratio = denominator === 0 ? 1 : numerator / denominator;
  if (min !== undefined && ratio < min) return "fail";
  return numerator === denominator ? "pass" : "fail";
}

function rule(
  id: AiAuditRuleId,
  applicable: boolean,
  numerator: number,
  denominator: number,
  details: string[],
  min: number | undefined,
): AiAuditRuleResult {
  return {
    id,
    applicable,
    numerator,
    denominator,
    status: ratioStatus(applicable, numerator, denominator, min),
    details,
  };
}

const LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;

/** Audit existing export text. This does not rebuild the site. */
export function auditAiExports(input: AiAuditInput): AiAuditReport {
  const catalog = input.catalog;
  const targets = new Set(input.linkTargets ?? input.expectedRoutes);
  const linkDetails: string[] = [];
  let links = 0;
  let validLinks = 0;
  for (const page of input.pages) {
    for (const match of page.markdown?.matchAll(LINK) ?? []) {
      const href = match[1] ?? "";
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      links += 1;
      const route = href.split("#")[0] || "/";
      if (targets.has(route)) validLinks += 1;
      else linkDetails.push(`${page.route} -> ${href}`);
    }
  }

  const exported = new Set(input.pages.map((page) => page.route));
  const missingPages = input.expectedRoutes.filter((route) => !exported.has(route));
  const symbols = catalog?.symbols ?? [];
  const undocumented = symbols.filter((symbol) => symbol.route && !exported.has(symbol.route));
  const components = catalog?.components ?? [];
  const incomplete = components.filter(
    (component) => !componentIsComplete(component, input.pageText?.[component.route ?? ""]),
  );
  const withExamples = components.filter((component) => component.examples.length > 0);

  const rules = [
    rule(
      "ai/links-valid",
      links > 0,
      validLinks,
      links,
      linkDetails,
      input.min?.["ai/links-valid"],
    ),
    rule(
      "ai/pages-exported",
      input.expectedRoutes.length > 0,
      input.expectedRoutes.length - missingPages.length,
      input.expectedRoutes.length,
      missingPages,
      input.min?.["ai/pages-exported"],
    ),
    rule(
      "ai/symbols-documented",
      symbols.length > 0,
      symbols.length - undocumented.length,
      symbols.length,
      undocumented.map((symbol) => symbol.id),
      input.min?.["ai/symbols-documented"],
    ),
    rule(
      "ai/components-complete",
      components.length > 0,
      components.length - incomplete.length,
      components.length,
      incomplete.map((component) => component.id),
      input.min?.["ai/components-complete"],
    ),
    rule(
      "ai/examples-present",
      components.length > 0,
      withExamples.length,
      components.length,
      components
        .filter((component) => component.examples.length === 0)
        .map((component) => component.id),
      input.min?.["ai/examples-present"],
    ),
  ];
  return {
    rules,
    failures: rules.filter((entry) => entry.status === "fail").map((entry) => entry.id),
  };
}

function componentIsComplete(component: CatalogComponent, pageText: string | undefined): boolean {
  if (!component.route) return false;
  if (!pageText) return false;
  return component.props.every((prop) => {
    const anchor = `prop-${prop.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`;
    return pageText.includes(anchor);
  });
}

/** True when a site base was applied twice, for example `/docs/docs/guide`. */
export function hasDoubleBasePrefix(value: string, base: string): boolean {
  const normalized = base === "/" ? "" : `/${base.replace(/^\/|\/$/g, "")}`;
  if (!normalized) return false;
  return (
    value.includes(`${normalized}${normalized}/`) || value.endsWith(`${normalized}${normalized}`)
  );
}

export interface KamodAuditIssue {
  id: string;
  category: "llm_context";
  severity: "medium";
  title: string;
  description: string;
  recommendation: string;
}

/** Subset of the Kamod AI Audit report checked in `kamod-ai-audit/packages/core/src/types.ts`. */
export interface KamodAuditReport {
  url: string;
  auditedAt: string;
  overallScore: number;
  categoryScores: Array<{ category: "llm_context"; score: number; issues: KamodAuditIssue[] }>;
  topFixes: KamodAuditIssue[];
  metadata: { title?: string; description?: string };
}

export function toKamodAuditReport(
  report: AiAuditReport,
  options: { url: string; auditedAt: string; title?: string; description?: string },
): KamodAuditReport {
  const applicable = report.rules.filter((entry) => entry.applicable && entry.denominator > 0);
  const score = applicable.length
    ? Math.round(
        (applicable.reduce((sum, entry) => sum + entry.numerator / entry.denominator, 0) /
          applicable.length) *
          100,
      )
    : 100;
  const issues: KamodAuditIssue[] = report.rules
    .filter((entry) => entry.status === "fail")
    .map((entry) => ({
      id: entry.id,
      category: "llm_context" as const,
      severity: "medium" as const,
      title: entry.id,
      description: `${entry.numerator}/${entry.denominator}`,
      recommendation: "Regenerate the AI export and fix the listed routes or anchors.",
    }));
  return {
    url: options.url,
    auditedAt: options.auditedAt,
    overallScore: score,
    categoryScores: [{ category: "llm_context", score, issues }],
    topFixes: issues,
    metadata: { title: options.title, description: options.description },
  };
}

export function contextHasMdxGap(
  pages: Array<{ route: string }>,
  mdxRoutes: string[],
  texts: Record<string, string>,
): string[] {
  return mdxRoutes.filter((route) => {
    const text = texts[route] ?? "";
    return (
      !pages.some((page) => page.route === route) ||
      text.trim().length === 0 ||
      /^\s*import\s/m.test(text)
    );
  });
}
