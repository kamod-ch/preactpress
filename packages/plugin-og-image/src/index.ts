import fs from "node:fs/promises";
import path from "node:path";
import {
  absoluteFileUrl,
  claimManagedOutput,
  type PageData,
  type PluginContext,
} from "@kamod-ch/preactpress";
import { ogRelativePath, renderOgPng } from "./png.js";

export interface OgImageOptions {
  project?: string;
  subtitle?: string;
  version?: string;
  logo?: string;
}

async function logoExists(root: string, logo: string | undefined): Promise<boolean> {
  if (!logo) return false;
  try {
    await fs.access(path.resolve(root, logo));
    return true;
  } catch {
    return false;
  }
}

export async function assignOgImage(
  page: PageData,
  context: PluginContext & { route: string },
  options: OgImageOptions,
): Promise<PageData | undefined> {
  if (page.image) return undefined;
  const lang = context.config.site.lang || "en";
  const relativePath = ogRelativePath(context.route, lang);
  const png = renderOgPng({
    title: page.title || context.config.site.title,
    project: options.project || context.config.site.title,
    subtitle: options.subtitle || page.description,
    version: options.version,
    logo: await logoExists(context.root, options.logo),
  });
  const absolute = path.join(context.outDir, relativePath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  let previous: Buffer | undefined;
  try {
    previous = await fs.readFile(absolute);
  } catch {
    previous = undefined;
  }
  if (!previous || !previous.equals(png)) await fs.writeFile(absolute, png);
  claimManagedOutput(context.config, relativePath, png, "preactpress:og-image");
  return { ...page, image: absoluteFileUrl(context.config, relativePath) };
}

export function ogImagePlugin(options: OgImageOptions = {}) {
  return {
    name: "preactpress:og-image",
    cacheKey: JSON.stringify(options),
    transformPageData(page: PageData, context: PluginContext & { route: string }) {
      return assignOgImage(page, context, options);
    },
  };
}

export { ogRelativePath, pngSize, renderOgPng } from "./png.js";
