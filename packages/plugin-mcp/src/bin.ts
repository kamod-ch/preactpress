#!/usr/bin/env node
import { runPluginCommand } from "./index.js";

const indexFlag = process.argv.indexOf("--index");
const index = indexFlag >= 0 ? process.argv[indexFlag + 1] : undefined;
const code = await runPluginCommand({ _: ["mcp"], index });
process.exitCode = code;
