import { createProcessor } from "@mdx-js/mdx";
import matter from "gray-matter";

/** Static attributes a plugin may turn into replacement markdown. Expressions are not executed. */
export interface AiComponentTextInput {
  name: string;
  attributes: Record<string, string>;
  /** True when an attribute or child could not be read without evaluating JavaScript. */
  dynamic: boolean;
  children: string;
}

export type AiComponentRenderer = (
  input: AiComponentTextInput,
) => string | undefined | void | Promise<string | undefined | void>;

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  depth?: number;
  lang?: string | null;
  url?: string | null;
  title?: string | null;
  alt?: string | null;
  ordered?: boolean | null;
  start?: number | null;
  name?: string | null;
  attributes?: MdAttribute[];
  checked?: boolean | null;
}

interface MdAttribute {
  type?: string;
  name?: string;
  value?: unknown;
}

type MdxProcessor = ReturnType<typeof createProcessor>;

let processor: MdxProcessor | undefined;

function mdxProcessor(): MdxProcessor {
  processor ??= createProcessor({ jsx: false });
  return processor;
}

function textOf(nodes: MdNode[] | undefined, render: AiComponentRenderer): Promise<string> {
  return renderChildren(nodes ?? [], render, "");
}

async function renderChildren(
  nodes: MdNode[],
  render: AiComponentRenderer,
  separator: string,
): Promise<string> {
  const parts: string[] = [];
  for (const node of nodes) {
    const rendered = (await renderNode(node, render)).trim();
    if (rendered) parts.push(rendered);
  }
  return parts.join(separator);
}

function inline(value: string): string {
  return value.replaceAll("\n", " ").trim();
}

/** Read a JSX attribute only when it is a static string or a template without expressions. */
export function staticAttribute(value: unknown): { text?: string; dynamic: boolean } {
  if (typeof value === "string") return { text: value, dynamic: false };
  if (!value || typeof value !== "object") return { dynamic: false };
  const record = value as { type?: string; value?: string; data?: { estree?: Estree } };
  if (record.type !== "mdxJsxAttributeValueExpression") return { dynamic: true };
  const expression = record.data?.estree?.body?.[0]?.expression;
  if (isStringLiteral(expression)) return { text: expression.value, dynamic: false };
  if (isPlainTemplate(expression)) {
    return {
      text: expression.quasis.map((quasi) => quasi.value?.cooked ?? "").join(""),
      dynamic: false,
    };
  }
  return { dynamic: true };
}

function isStringLiteral(
  value: TemplateExpr | LiteralExpr | undefined,
): value is LiteralExpr & { value: string } {
  return value?.type === "Literal" && "value" in value && typeof value.value === "string";
}

function isPlainTemplate(
  value: TemplateExpr | LiteralExpr | undefined,
): value is TemplateExpr & { quasis: Array<{ value?: { cooked?: string } }> } {
  return (
    value?.type === "TemplateLiteral" &&
    (value.expressions ?? []).length === 0 &&
    Array.isArray(value.quasis)
  );
}

interface Estree {
  body?: Array<{ expression?: TemplateExpr | LiteralExpr }>;
}

interface LiteralExpr {
  type: "Literal";
  value?: unknown;
}

interface TemplateExpr {
  type: string;
  expressions?: unknown[];
  quasis?: Array<{ value?: { cooked?: string } }>;
}

function componentAttributes(node: MdNode): {
  attributes: Record<string, string>;
  dynamic: boolean;
} {
  const attributes: Record<string, string> = {};
  let dynamic = false;
  for (const attribute of node.attributes ?? []) {
    if (!attribute.name || attribute.type === "mdxJsxExpressionAttribute") {
      dynamic = true;
      continue;
    }
    const read = staticAttribute(attribute.value);
    if (read.dynamic) dynamic = true;
    if (read.text !== undefined) attributes[attribute.name] = read.text;
    else if (attribute.value === null || attribute.value === undefined)
      attributes[attribute.name] = "true";
  }
  return { attributes, dynamic };
}

/** Built-in static replacements. Plugins may override these by name. */
export function defaultAiComponentText(input: AiComponentTextInput): string | undefined {
  if (input.name === "Playground") {
    if (!input.attributes.code) return "Playground example is missing.";
    return ["```tsx", input.attributes.code.replace(/\n$/, ""), "```"].join("\n");
  }
  if (input.name === "Mermaid") {
    const chart = input.attributes.chart ?? input.attributes.code ?? input.children;
    if (!chart) return "Mermaid diagram is missing.";
    return ["```mermaid", chart.replace(/\n$/, ""), "```"].join("\n");
  }
  if (input.name === "ComponentReference") {
    const name = input.attributes.name ?? input.attributes.component ?? "component";
    const lines = [`Component reference: ${name}`];
    if (input.children.trim()) lines.push("", input.children.trim());
    return lines.join("\n");
  }
  return undefined;
}

async function renderJsx(node: MdNode, render: AiComponentRenderer): Promise<string> {
  const name = node.name ?? "Component";
  const { attributes, dynamic } = componentAttributes(node);
  const children = await renderChildren(node.children ?? [], render, "\n\n");
  const input: AiComponentTextInput = {
    name,
    attributes,
    dynamic: dynamic || children.includes("Expression omitted."),
    children,
  };
  const replacement = await render(input);
  if (typeof replacement === "string") return replacement;
  const fallback = defaultAiComponentText(input);
  if (fallback !== undefined) return fallback;
  const urls = Object.entries(attributes)
    .filter(([, value]) => /^https?:\/\//.test(value))
    .map(([key, value]) => `${key}: ${value}`);
  const body = [children.trim(), ...urls].filter(Boolean).join("\n\n");
  return body || name;
}

async function renderNode(node: MdNode, render: AiComponentRenderer): Promise<string> {
  switch (node.type) {
    case "root":
      return renderChildren(node.children ?? [], render, "\n\n");
    case "mdxjsEsm":
    case "mdxjsesm":
      return "";
    case "mdxFlowExpression":
    case "mdxTextExpression":
      return "Expression omitted.";
    case "mdxJsxFlowElement":
    case "mdxJsxTextElement":
      return renderJsx(node, render);
    case "heading": {
      const depth = Math.min(Math.max(node.depth ?? 1, 1), 6);
      return `${"#".repeat(depth)} ${inline(await textOf(node.children, render))}`;
    }
    case "paragraph":
      return inline(await textOf(node.children, render));
    case "text":
      return node.value ?? "";
    case "emphasis":
      return `*${inline(await textOf(node.children, render))}*`;
    case "strong":
      return `**${inline(await textOf(node.children, render))}**`;
    case "inlineCode":
      return `\`${node.value ?? ""}\``;
    case "code": {
      const lang = node.lang ?? "";
      return `\`\`\`${lang}\n${node.value ?? ""}\n\`\`\``;
    }
    case "link": {
      const label = inline(await textOf(node.children, render)) || node.url || "";
      if (!node.url?.trim() || node.url.trim().toLowerCase().startsWith("javascript:"))
        return label;
      return `[${label}](${node.url})`;
    }
    case "image": {
      if (!node.url?.trim()) return node.alt ?? "";
      return `![${node.alt ?? ""}](${node.url})`;
    }
    case "list": {
      const items = node.children ?? [];
      const lines: string[] = [];
      for (let index = 0; index < items.length; index += 1) {
        const marker = node.ordered ? `${(node.start ?? 1) + index}. ` : "- ";
        const body = (await renderNode(items[index]!, render)).trim();
        lines.push(`${marker}${body}`);
      }
      return lines.join("\n");
    }
    case "listItem": {
      const body = await renderChildren(node.children ?? [], render, "\n");
      return node.checked === true ? `[x] ${body}` : node.checked === false ? `[ ] ${body}` : body;
    }
    case "blockquote":
      return (await renderChildren(node.children ?? [], render, "\n\n"))
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "thematicBreak":
      return "---";
    case "table":
      return renderTable(node, render);
    case "break":
      return "\n";
    case "html":
      return "";
    default:
      return renderChildren(node.children ?? [], render, "");
  }
}

async function renderTable(node: MdNode, render: AiComponentRenderer): Promise<string> {
  const rows = node.children ?? [];
  const rendered: string[][] = [];
  for (const row of rows) {
    const cells: string[] = [];
    for (const cell of row.children ?? []) {
      cells.push(inline(await textOf(cell.children, render)).replaceAll("|", "\\|"));
    }
    rendered.push(cells);
  }
  if (rendered.length === 0) return "";
  const width = Math.max(...rendered.map((row) => row.length));
  const padded = rendered.map((row) => [
    ...row,
    ...Array.from({ length: width - row.length }, () => ""),
  ]);
  const header = padded[0] ?? [];
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...padded.slice(1).map((row) => `| ${row.join(" | ")} |`),
  ];
  return lines.join("\n");
}

/**
 * Convert MDX to markdown without running JSX or expressions.
 * Imports are dropped. Unknown components keep their children.
 */
export async function mdxSourceToMarkdown(
  source: string,
  render: AiComponentRenderer = defaultAiComponentRenderer,
): Promise<string> {
  const body = matter(source).content;
  const tree = mdxProcessor().parse(body) as MdNode;
  return (await renderNode(tree, render)).replace(/\n{3,}/g, "\n\n").trim();
}

async function defaultAiComponentRenderer(
  input: AiComponentTextInput,
): Promise<string | undefined> {
  return defaultAiComponentText(input);
}
