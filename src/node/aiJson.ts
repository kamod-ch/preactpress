import fs from "node:fs/promises";
import path from "node:path";

/**
 * Checked against the local schema file
 * `ai.json.org/ai.json/schema/v1.json` (`$id` https://ai-json.org/schema/v1.json, version 1).
 * Only keys present in that schema are written. Permissions, secrets, and directory listings are omitted.
 */
export const AI_JSON_SCHEMA_URL = "https://ai-json.org/schema/v1.json";
export const AI_JSON_VERSION = 1;

const RELATIVE_PATH = /^(?!\/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!.*(?:^|\/)\.\.(?:\/|$)).+$/;

export interface DocsAiJson {
  $schema: typeof AI_JSON_SCHEMA_URL;
  version: typeof AI_JSON_VERSION;
  project: { name: string; type: string };
  commands: Record<string, string>;
  context?: { docs: string };
}

export interface AiJsonWriteResult {
  status: "disabled" | "written" | "unchanged" | "conflict" | "invalid";
  message?: string;
}

export function createDocsAiJson(projectName: string, docsPath?: string): DocsAiJson {
  const document: DocsAiJson = {
    $schema: AI_JSON_SCHEMA_URL,
    version: AI_JSON_VERSION,
    project: { name: projectName, type: "docs" },
    commands: {},
  };
  if (docsPath) document.context = { docs: docsPath };
  return document;
}

export function validateDocsAiJson(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return ["ai.json must be an object"];
  const record = value as Record<string, unknown>;
  const issues: string[] = [];
  const allowed = new Set([
    "$schema",
    "version",
    "project",
    "commands",
    "context",
    "permissions",
    "quality",
  ]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) issues.push(`unknown property ${key}`);
  }
  if (record.$schema !== undefined && record.$schema !== AI_JSON_SCHEMA_URL)
    issues.push("unexpected $schema");
  if (record.version !== AI_JSON_VERSION) issues.push("version must be 1");
  if (!record.project || typeof record.project !== "object") issues.push("project is required");
  if (!record.commands || typeof record.commands !== "object" || Array.isArray(record.commands)) {
    issues.push("commands is required");
  }
  const context = record.context;
  if (context !== undefined) {
    if (!context || typeof context !== "object" || Array.isArray(context))
      issues.push("context must be an object");
    else {
      const docs = (context as { docs?: unknown }).docs;
      if (docs !== undefined && (typeof docs !== "string" || !RELATIVE_PATH.test(docs))) {
        issues.push("context.docs must be a relative project path");
      }
    }
  }
  return issues;
}

export function assertRelativeDocsPath(
  docsPath: string | undefined,
  base: string,
): string | undefined {
  if (!docsPath) return undefined;
  if (!RELATIVE_PATH.test(docsPath)) {
    throw new Error(`ai.aiJson.docs must be a relative project path, received ${docsPath}`);
  }
  const normalizedBase = base === "/" ? "" : base.replace(/^\/|\/$/g, "");
  if (
    normalizedBase &&
    docsPath.split("/").includes(normalizedBase) &&
    docsPath.includes(`${normalizedBase}/${normalizedBase}`)
  ) {
    throw new Error(`ai.aiJson.docs repeats the site base ${base}`);
  }
  return docsPath;
}

export async function writeProjectAiJson(
  root: string,
  document: DocsAiJson | undefined,
): Promise<AiJsonWriteResult> {
  if (!document) return { status: "disabled" };
  const issues = validateDocsAiJson(document);
  if (issues.length > 0) return { status: "invalid", message: issues.join("; ") };
  const target = path.join(root, "ai.json");
  const next = `${JSON.stringify(document, null, 2)}\n`;
  try {
    const current = await fs.readFile(target, "utf8");
    if (current === next) return { status: "unchanged" };
    return {
      status: "conflict",
      message: "ai.json already exists and was left unchanged",
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await fs.writeFile(target, next, "utf8");
  return { status: "written" };
}
