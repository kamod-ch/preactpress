import { withBase } from "@kamod-ch/preactpress/client";

/** Apply the Vite base once. Hash, query, relative, and external links stay unchanged. */
export function siteHref(href: string): string {
  return withBase(import.meta.env.BASE_URL || "/", href);
}
