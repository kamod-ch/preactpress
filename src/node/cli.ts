import path from "node:path";
import process from "node:process";
import readline from "node:readline/promises";
import minimist from "minimist";
import c from "picocolors";
import { INIT_TEMPLATES } from "./init.js";
import { PACKAGE_ROOT } from "./packageRoot.js";

const argv = minimist(process.argv.slice(2));
const first = argv._[0] as string | undefined;
const wantsHelp =
  Boolean(argv.help || argv.h) || first === "help" || first === "--help" || first === "-h";

function isPackageRoot(cwd: string): boolean {
  const a = path.resolve(cwd);
  const b = path.resolve(PACKAGE_ROOT);
  if (a === b) return true;
  try {
    return process.cwd() === cwd && path.resolve(process.cwd()) === b;
  } catch {
    return false;
  }
}

function printUsage(): void {
  console.log(
    [
      "",
      c.bold("preactpress") + " <command> [root]",
      "",
      c.dim("Commands:"),
      "  dev       Start Vite dev server",
      "  build     Production build (SSR + static)",
      "  preview   Serve the production build",
      "  check     Validate documentation quality, links, metadata, and config",
      "  workspaces  Run check or build across monorepo documentation sites",
      "  version   Snapshot current docs into versions/<value>",
      "  init      Scaffold .preactpress + starter files in [root] or cwd",
      "            Existing files abort the command unless --force or --merge is set",
      "            A terminal outside CI asks for the directory, starter, and package manager",
      "  doctor    Read-only project diagnosis (runtime, dependencies, paths, URLs)",
      "  ai        Generate, validate, inspect, or audit AI exports",
      "  mcp       Serve a local documentation MCP server (optional package)",
      "  skills    Generate agent skills from the component catalog (optional package)",
      "  migrate   Migrate from another docs framework (vitepress, …)",
      `            Templates: ${INIT_TEMPLATES.join(", ")}`,
      "",
      c.dim("In this repo (package root, no site):"),
      "  pnpm run dev           Dev server for the bundled ./templates/default site",
      "  pnpm run preview       Build + preview ./templates/default (production output)",
      "",
      c.dim("Options:"),
      "  --port <n>   Port for dev / preview",
      "  --host       Host for dev / preview",
      "  --open       Open browser for dev",
      "  --base <p>   Override configured site.base",
      `  --template <name>  Starter: ${INIT_TEMPLATES.join(", ")}`,
      "  --format <fmt>     check output format: human (default) or json",
      "  --strict           Treat check warnings as errors",
      "  --external         Verify external http(s) links during check",
      "  --output <path>    Write check JSON report to a file",
      "  --label <text>     Label for preactpress version snapshots",
      "  --dry-run          Preview init or a version snapshot without writing files",
      "  --force            Overwrite starter files that already exist",
      "  --merge            Add missing starter files, scripts, and dependencies",
      "  -h, --help   Show this help",
      "",
    ].join("\n"),
  );
}

function resolveRootArg(cmd: string, rootArg: string | undefined): string | undefined {
  if (rootArg || !isPackageRoot(process.cwd())) return rootArg;
  if (cmd === "dev" || cmd === "build" || cmd === "preview" || cmd === "serve" || cmd === "check") {
    const templateRoot = path.join(PACKAGE_ROOT, "templates", "default");
    console.log(
      c.yellow(
        `No site root was passed from the PreactPress package root; using bundled template site at ${templateRoot}.`,
      ),
    );
    return templateRoot;
  }
  return rootArg;
}

function positionalRoot(): string | undefined {
  const candidate = argv._[1] ? String(argv._[1]) : undefined;
  return candidate && !candidate.startsWith("-") ? candidate : undefined;
}

function logError(message: string, err?: unknown): void {
  const parts = [c.red(message)];
  if (err && typeof err === "object" && "message" in err) {
    parts.push(String((err as { message: unknown }).message));
  }
  if (err && typeof err === "object" && "stack" in err && process.env.DEBUG) {
    parts.push(String((err as { stack: unknown }).stack));
  }
  console.error(parts.filter(Boolean).join("\n"));
}

async function main(): Promise<void> {
  if (first === "ai" || first === "mcp" || first === "skills") {
    const { runAgentCommand } = await import("./agentCommands.js");
    const code = await runAgentCommand(first, argv);
    if (code !== 0) process.exitCode = code;
    return;
  }

  if (wantsHelp) {
    printUsage();
    return;
  }

  if (!first && isPackageRoot(process.cwd())) {
    printUsage();
    console.log(
      c.yellow(
        "No site command was run because this directory contains the PreactPress CLI sources. Use `pnpm run dev` for the bundled starter site.",
      ),
    );
    return;
  }

  const cmd = first ?? "dev";
  const root = resolveRootArg(cmd, positionalRoot());

  if (cmd === "migrate") {
    const adapter = argv._[1] ? String(argv._[1]) : undefined;
    if (!adapter || adapter === "help" || argv.help || argv.h) {
      const { printMigrateUsage } = await import("./migrateCommand.js");
      printMigrateUsage();
      if (!adapter || adapter === "help") return;
      process.exitCode = 1;
      return;
    }
    const formatArg = argv.format ? String(argv.format) : "human";
    if (formatArg !== "human" && formatArg !== "json") {
      logError(`Unknown migrate format "${formatArg}". Use human or json.`);
      process.exitCode = 1;
      return;
    }
    const { runMigrateCommand } = await import("./migrateCommand.js");
    const exitCode = await runMigrateCommand({
      adapter,
      source: argv.source ? String(argv.source) : undefined,
      output: argv.output ? String(argv.output) : undefined,
      dryRun: Boolean(argv["dry-run"] ?? argv.dryRun),
      format: formatArg,
      report: argv.report ? String(argv.report) : undefined,
    });
    if (exitCode !== 0) process.exitCode = exitCode;
    return;
  }

  if (cmd === "init") {
    const dir = root ? path.resolve(root) : process.cwd();
    const force = Boolean(argv.force);
    const merge = Boolean(argv.merge);
    if (force && merge) {
      logError("preactpress init: use only one of --force or --merge");
      process.exitCode = 1;
      return;
    }
    const dryRun = Boolean(argv["dry-run"] ?? argv.dryRun);
    const { confirmed, formatInitPreview, resolveGuidedInit } = await import("./initPrompt.js");
    const { init } = await import("./init.js");
    const interactive = Boolean(process.stdin.isTTY) && !process.env.CI && !argv.template;
    const rl = interactive
      ? readline.createInterface({ input: process.stdin, output: process.stdout })
      : undefined;
    const guided = await resolveGuidedInit(
      {
        isTTY: Boolean(process.stdin.isTTY),
        ci: Boolean(process.env.CI),
        readLine: async () => {
          try {
            return (await rl?.question("")) ?? null;
          } catch {
            return null;
          }
        },
        write: (text) => process.stdout.write(text),
      },
      {
        dir,
        template: argv.template ? String(argv.template) : undefined,
        dryRun,
        force,
        merge,
      },
    );
    rl?.close();
    if (guided.cancelled) return;
    const install = guided.packageManager === "yarn" ? "yarn" : guided.packageManager;
    const dev = guided.packageManager === "yarn" ? "yarn dev" : `${guided.packageManager} run dev`;
    if (guided.prompted && !dryRun) {
      const preview = await init(path.resolve(guided.dir), {
        template: guided.template,
        dryRun: true,
        force,
        merge,
      });
      process.stdout.write(formatInitPreview(preview.root, preview.planned));
      const rlConfirm = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      let answer: string | null = null;
      try {
        answer = await rlConfirm.question("");
      } catch {
        answer = null;
      }
      rlConfirm.close();
      if (!confirmed(answer)) return;
    }
    const result = await init(path.resolve(guided.dir), {
      template: guided.template,
      dryRun,
      force,
      merge,
    });
    if (result.dryRun) {
      console.log(
        c.yellow(`Dry run: would write ${result.planned.length} paths in ${result.root}`),
      );
      for (const rel of result.planned) console.log(`  ${rel}`);
      return;
    }
    const templateLabel =
      result.template === "default" ? "default template" : `${result.template} template`;
    console.log(
      c.green(`Scaffolded PreactPress site in ${result.root} using the ${templateLabel}`),
    );
    console.log("");
    console.log(c.dim("Next steps:"));
    const rel = path.relative(process.cwd(), result.root);
    if (rel && rel !== ".") {
      const cdTarget = rel.startsWith("..") ? result.root : rel;
      console.log(`  cd ${cdTarget}`);
    }
    console.log(`  ${install} install`);
    console.log(`  ${dev}      # http://localhost:5173`);
    return;
  }

  if (cmd === "doctor") {
    const dir = root ? path.resolve(root) : process.cwd();
    const formatArg = argv.format ? String(argv.format) : "human";
    if (formatArg !== "human" && formatArg !== "json") {
      logError(`Unknown doctor format "${formatArg}". Use human or json.`);
      process.exitCode = 1;
      return;
    }
    const { diagnoseProject, formatDoctorHuman } = await import("./doctor.js");
    const report = await diagnoseProject(dir);
    if (formatArg === "json") process.stdout.write(`${JSON.stringify(report)}\n`);
    else process.stdout.write(formatDoctorHuman(report));
    if (!report.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "build") {
    const { build } = await import("./build.js");
    await build(root, { base: argv.base ? String(argv.base) : undefined });
    console.log(c.green("Build finished."));
    return;
  }

  if (cmd === "preview" || cmd === "serve") {
    const { preview } = await import("./serve.js");
    await preview(root, {
      port: argv.port ? Number(argv.port) : undefined,
      host: parseHostFlag(argv.host),
      base: argv.base ? String(argv.base) : undefined,
    });
    return;
  }

  if (cmd === "version") {
    const versionValue = argv._[1] ? String(argv._[1]) : undefined;
    if (!versionValue) {
      logError('Usage: preactpress version <value> [--label "Label"] [--dry-run]');
      process.exitCode = 1;
      return;
    }
    const { runVersionCommand } = await import("./versionCommand.js");
    const exitCode = await runVersionCommand(root, {
      value: versionValue,
      label: argv.label ? String(argv.label) : undefined,
      dryRun: Boolean(argv["dry-run"] ?? argv.dryRun),
    });
    if (exitCode !== 0) process.exitCode = exitCode;
    return;
  }

  if (cmd === "workspaces") {
    const sub = argv._[1] ? String(argv._[1]) : undefined;
    if (sub !== "check" && sub !== "build") {
      logError("Usage: preactpress workspaces check|build [root]");
      process.exitCode = 1;
      return;
    }
    const { runWorkspacesCommand } = await import("./workspacesCommand.js");
    const exitCode = await runWorkspacesCommand({ command: sub, root });
    if (exitCode !== 0) process.exitCode = exitCode;
    return;
  }

  if (cmd === "check") {
    const { runCheckCommand } = await import("./checkOutput.js");
    const formatArg = argv.format ? String(argv.format) : "human";
    if (formatArg !== "human" && formatArg !== "json") {
      logError(`Unknown check format "${formatArg}". Use human or json.`);
      process.exitCode = 1;
      return;
    }
    const exitCode = await runCheckCommand(root, {
      strict: Boolean(argv.strict),
      external: Boolean(argv.external),
      format: formatArg,
      output: argv.output ? String(argv.output) : undefined,
    });
    if (exitCode !== 0) process.exitCode = exitCode;
    return;
  }

  if (cmd === "dev") {
    const { createServer } = await import("./server.js");
    const port = argv.port ? Number(argv.port) : undefined;
    const server = await createServer(root, {
      port,
      strictPort: port !== undefined,
      host: parseHostFlag(argv.host),
      open: Boolean(argv.open),
      base: argv.base ? String(argv.base) : undefined,
    });
    await server.listen();
    server.printUrls();
    return;
  }

  logError(`Unknown command "${cmd}". Try dev, build, preview, check, version, migrate, or init.`);
  process.exitCode = 1;
}

function parseHostFlag(value: unknown): string | boolean | undefined {
  if (value === undefined) return undefined;
  if (value === true) return true;
  return String(value);
}

main().catch((err) => {
  logError("preactpress failed.", err);
  process.exit(1);
});
