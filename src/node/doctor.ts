import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { SiteAddressConflictError, resolveSiteAddress } from "../shared/url.js";
import { peerRangeSatisfied } from "./init.js";
import { PACKAGE_ROOT } from "./packageRoot.js";

export interface DoctorFinding {
  id: string;
  severity: "error" | "warning";
  path: string;
  message: string;
  fix: string;
}

export interface DoctorReport {
  ok: boolean;
  runtime: { node: string; preactpress: string };
  environment: DoctorFinding[];
  content: DoctorFinding[];
}

const OPTIONAL_PACKAGES = ["@preactpress/plugin-mermaid", "@preactpress/plugin-playground"];

async function readJson(file: string): Promise<Record<string, unknown> | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function stringField(source: string, key: string): string | undefined {
  const match = source.match(new RegExp(`${key}\\s*:\\s*["']([^"']+)["']`));
  return match?.[1];
}

function blockAfter(source: string, key: string): string {
  const start = source.search(new RegExp(`${key}\\s*:\\s*\\{`));
  if (start < 0) return "";
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  return "";
}

function finding(
  id: string,
  severity: "error" | "warning",
  filePath: string,
  message: string,
  fix: string,
): DoctorFinding {
  return { id, severity, path: filePath, message, fix };
}

export async function diagnoseProject(root: string): Promise<DoctorReport> {
  const environment: DoctorFinding[] = [];
  const content: DoctorFinding[] = [];
  const core = await readJson(path.join(PACKAGE_ROOT, "package.json"));
  const preactpress = typeof core?.version === "string" ? core.version : "0.0.0";
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (!Number.isFinite(nodeMajor) || nodeMajor < 20) {
    environment.push(
      finding(
        "runtime-node",
        "error",
        "node",
        `Node.js ${process.versions.node} is below the required 20.`,
        "Install Node.js 20 or newer and run the command again.",
      ),
    );
  }

  const manifestPath = path.join(root, "package.json");
  const manifest = await readJson(manifestPath);
  if (!manifest) {
    environment.push(
      finding(
        "missing-manifest",
        "error",
        "package.json",
        "The project has no package.json.",
        "Run preactpress init in this directory or add a package.json.",
      ),
    );
  } else {
    const deps = {
      ...(manifest.dependencies as Record<string, string> | undefined),
      ...(manifest.devDependencies as Record<string, string> | undefined),
    };
    let siteRequire: NodeRequire | undefined;
    try {
      siteRequire = createRequire(manifestPath);
    } catch {
      siteRequire = undefined;
    }
    for (const [name, spec] of Object.entries(deps)) {
      if (typeof spec !== "string") continue;
      if (spec.startsWith("file:") || spec.startsWith("link:")) {
        const target = path.resolve(root, spec.slice(spec.indexOf(":") + 1));
        try {
          await fs.stat(target);
        } catch {
          environment.push(
            finding(
              "dependency-path",
              "error",
              name,
              `${name} points at ${spec}, which does not exist.`,
              `Restore the folder or replace ${spec} with a published version.`,
            ),
          );
        }
      }
      if (!siteRequire || (!name.startsWith("@preactpress/") && name !== "@kamod-ch/preactpress")) {
        continue;
      }
      let resolved: string | undefined;
      try {
        resolved = siteRequire.resolve(`${name}/package.json`);
      } catch {
        environment.push(
          finding(
            "unresolved-dependency",
            "warning",
            name,
            `${name} is declared but not installed.`,
            "Run the package manager install from the site directory. Doctor does not install packages.",
          ),
        );
        continue;
      }
      const installed = await readJson(resolved);
      const peers = installed?.peerDependencies as Record<string, string> | undefined;
      const range = peers?.["@kamod-ch/preactpress"];
      if (!range) continue;
      let coreVersion = preactpress;
      try {
        const coreJson = siteRequire.resolve("@kamod-ch/preactpress/package.json");
        const installedCore = await readJson(coreJson);
        if (typeof installedCore?.version === "string") coreVersion = installedCore.version;
      } catch {
        /* use the CLI package version */
      }
      if (!peerRangeSatisfied(coreVersion, range)) {
        environment.push(
          finding(
            "peer-conflict",
            "error",
            name,
            `${name} expects @kamod-ch/preactpress ${range}, but ${coreVersion} is installed.`,
            `Install a PreactPress version that satisfies ${range}, or upgrade ${name}.`,
          ),
        );
      }
    }

    const configPath = path.join(root, ".preactpress", "config.ts");
    let configSource = "";
    try {
      configSource = await fs.readFile(configPath, "utf8");
    } catch {
      content.push(
        finding(
          "missing-config",
          "error",
          ".preactpress/config.ts",
          "The PreactPress config file is missing.",
          "Run preactpress init or add .preactpress/config.ts.",
        ),
      );
    }
    if (configSource) {
      const siteBlock = blockAfter(configSource, "site");
      const url = stringField(siteBlock, "url");
      const base = stringField(siteBlock, "base");
      try {
        resolveSiteAddress({ url, base });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid site address.";
        environment.push(
          finding(
            "base-url",
            "error",
            ".preactpress/config.ts",
            message,
            error instanceof SiteAddressConflictError
              ? "Set site.url to the origin only and put the project path in site.base."
              : "Set site.url to an absolute origin, without a query or hash.",
          ),
        );
      }
      for (const packageName of OPTIONAL_PACKAGES) {
        if (!configSource.includes(packageName)) continue;
        const declared = packageName in deps;
        let resolvable = false;
        try {
          siteRequire?.resolve(`${packageName}/package.json`);
          resolvable = true;
        } catch {
          resolvable = false;
        }
        if (!declared && !resolvable) {
          environment.push(
            finding(
              "optional-integration",
              "warning",
              packageName,
              `${packageName} is referenced by the config but is not installed.`,
              `Add ${packageName} to devDependencies, or remove it from the config.`,
            ),
          );
        }
      }
    }

    const srcDir = configSource ? (stringField(configSource, "srcDir") ?? ".") : ".";
    const outDir = configSource ? (stringField(configSource, "outDir") ?? "dist") : "dist";
    const srcPath = path.resolve(root, srcDir);
    const outPath = path.resolve(root, outDir);
    if (srcPath === outPath) {
      content.push(
        finding(
          "output-collision",
          "error",
          outDir,
          "The output directory is the same as the source directory.",
          "Set build.outDir to a different folder, usually dist.",
        ),
      );
    } else {
      try {
        const stat = await fs.stat(outPath);
        if (!stat.isDirectory()) {
          content.push(
            finding(
              "output-collision",
              "error",
              outDir,
              "The output path exists and is not a directory.",
              `Remove the file at ${outDir} or choose another build.outDir.`,
            ),
          );
        }
      } catch {
        /* missing output is expected before the first build */
      }
    }
    if (configSource) {
      let hasEntry = false;
      for (const name of ["index.md", "index.mdx"]) {
        try {
          await fs.stat(path.join(srcPath, name));
          hasEntry = true;
        } catch {
          /* try the other name */
        }
      }
      if (!hasEntry) {
        content.push(
          finding(
            "missing-entry",
            "error",
            path.posix.join(srcDir === "." ? "" : srcDir, "index.md"),
            "The site has no index.md or index.mdx entry page.",
            "Add index.md at the source root, or point srcDir at the folder that contains it.",
          ),
        );
      }
    }
  }

  const errors = [...environment, ...content].filter((item) => item.severity === "error");
  return {
    ok: errors.length === 0,
    runtime: { node: process.versions.node, preactpress },
    environment,
    content,
  };
}

export function formatDoctorHuman(report: DoctorReport): string {
  const lines = [
    "PreactPress doctor",
    `Node.js ${report.runtime.node}`,
    `PreactPress ${report.runtime.preactpress}`,
    "",
  ];
  const findings = [...report.environment, ...report.content];
  if (!findings.length) {
    lines.push("No issues found.");
    return `${lines.join("\n")}\n`;
  }
  for (const item of findings) {
    lines.push(`${item.severity} ${item.id}`);
    lines.push(`  ${item.path}`);
    lines.push(`  ${item.message}`);
    lines.push(`  Fix: ${item.fix}`);
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
