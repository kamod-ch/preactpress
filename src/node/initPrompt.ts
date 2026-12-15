import { INIT_TEMPLATES, type InitTemplateName } from "./init.js";

export type InitPackageManager = "pnpm" | "npm" | "yarn";

export interface InitPromptIO {
  isTTY: boolean;
  ci: boolean;
  readLine(): Promise<string | null>;
  write(text: string): void;
}

export interface GuidedInitRequest {
  dir: string;
  template?: string;
  dryRun?: boolean;
  force?: boolean;
  merge?: boolean;
}

export interface GuidedInitDecision {
  cancelled: boolean;
  prompted: boolean;
  dir: string;
  template?: string;
  packageManager: InitPackageManager;
  dryRun?: boolean;
  force?: boolean;
  merge?: boolean;
}

const PACKAGE_MANAGERS: InitPackageManager[] = ["pnpm", "npm", "yarn"];

interface StarterGroup {
  label: string;
  templates: readonly InitTemplateName[];
}

const STARTER_GROUPS: StarterGroup[] = [
  { label: "Minimal", templates: ["default"] },
  {
    label: "Documentation",
    templates: ["docs", "guide", "product-docs", "saas-docs", "knowledge-base"],
  },
  { label: "Components", templates: ["components" as InitTemplateName] },
  { label: "API", templates: ["api-docs"] },
  { label: "Blog", templates: ["blog"] },
];

export function starterChoices(): Array<{ group: string; template: InitTemplateName }> {
  const known = new Set<string>(INIT_TEMPLATES);
  const grouped = new Set<string>();
  const choices: Array<{ group: string; template: InitTemplateName }> = [];
  for (const group of STARTER_GROUPS) {
    const templates = group.templates.filter((template) => known.has(template));
    if (!templates.length) continue;
    for (const template of templates) {
      grouped.add(template);
      choices.push({ group: group.label, template });
    }
  }
  for (const template of INIT_TEMPLATES) {
    if (grouped.has(template)) continue;
    choices.push({ group: "Also available", template });
  }
  return choices;
}

function aborted(line: string | null): boolean {
  return line == null || line === "\u001b" || line === "\u0003";
}

/**
 * Interactive init for a TTY outside CI. Explicit templates and non-interactive
 * calls return immediately and do not read input.
 */
export async function resolveGuidedInit(
  io: InitPromptIO,
  request: GuidedInitRequest,
): Promise<GuidedInitDecision> {
  const base: GuidedInitDecision = {
    cancelled: false,
    prompted: false,
    dir: request.dir,
    template: request.template,
    packageManager: "pnpm",
    dryRun: request.dryRun,
    force: request.force,
    merge: request.merge,
  };
  if (!io.isTTY || io.ci || request.template) return base;

  io.write(`Target directory [${request.dir}]: `);
  const dirLine = await io.readLine();
  if (aborted(dirLine)) return { ...base, cancelled: true, prompted: true };
  const dir = dirLine?.trim() ? dirLine.trim() : request.dir;

  const choices = starterChoices();
  io.write("\nStarter:\n");
  let lastGroup = "";
  choices.forEach((choice, index) => {
    if (choice.group !== lastGroup) {
      io.write(`  ${choice.group}\n`);
      lastGroup = choice.group;
    }
    io.write(`    ${index + 1}) ${choice.template}\n`);
  });
  io.write("Choose a starter [1]: ");
  const starterLine = await io.readLine();
  if (aborted(starterLine)) return { ...base, dir, cancelled: true, prompted: true };
  const starterIndex = starterLine?.trim() ? Number(starterLine.trim()) : 1;
  const starter = choices[starterIndex - 1];
  if (!starter || !Number.isInteger(starterIndex)) {
    throw new Error(
      `unknown init template "${starterLine?.trim() || ""}". Available templates: ${INIT_TEMPLATES.join(", ")}`,
    );
  }

  io.write("\nPackage manager:\n");
  PACKAGE_MANAGERS.forEach((manager, index) => {
    io.write(`  ${index + 1}) ${manager}\n`);
  });
  io.write("Choose a package manager [1]: ");
  const managerLine = await io.readLine();
  if (aborted(managerLine)) return { ...base, dir, cancelled: true, prompted: true };
  const managerIndex = managerLine?.trim() ? Number(managerLine.trim()) : 1;
  const packageManager = PACKAGE_MANAGERS[managerIndex - 1];
  if (!packageManager || !Number.isInteger(managerIndex)) {
    throw new Error("unknown package manager. Available package managers: pnpm, npm, yarn");
  }

  return {
    ...base,
    prompted: true,
    dir,
    template: starter.template,
    packageManager,
  };
}

export function formatInitPreview(root: string, planned: string[]): string {
  return [
    `Planned files in ${root}:`,
    ...planned.map((rel) => `  ${rel}`),
    "Write these files? [y/N]: ",
  ].join("\n");
}

export function confirmed(line: string | null): boolean {
  if (aborted(line)) return false;
  return line?.trim().toLowerCase() === "y" || line?.trim().toLowerCase() === "yes";
}
