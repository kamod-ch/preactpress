/** Public URL helpers. Page routes and files are explicit; a dot in a path does not decide the kind. */

export class SiteAddressConflictError extends Error {
  readonly urlPath: string;
  readonly base: string;

  constructor(urlPath: string, base: string) {
    super(
      `site.url path "${urlPath}" conflicts with site.base "${base}". Set site.url to the origin (for example https://example.com) and put the project path in site.base or pass --base.`,
    );
    this.name = "SiteAddressConflictError";
    this.urlPath = urlPath;
    this.base = base;
  }
}

export interface ResolvedSiteAddress {
  /** Origin without a path, such as `https://kamod-ch.github.io`. */
  url?: string;
  /** Single project path, such as `/preactpress`. */
  base: string;
}

export function isSchemeOrProtocolRelative(link: string): boolean {
  return link.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(link);
}

/** Leave anchors, queries, relative links, external URLs, mailto, and protocol-relative URLs unchanged. */
export function withBase(base: string, link: string): string {
  if (!link || link.startsWith("#") || link.startsWith("?") || isSchemeOrProtocolRelative(link)) {
    return link;
  }
  if (!link.startsWith("/")) return link;
  const normalizedBase = !base || base === "/" ? "" : base.replace(/\/+$/, "");
  if (!normalizedBase) return link;
  if (
    link === normalizedBase ||
    link.startsWith(`${normalizedBase}/`) ||
    link.startsWith(`${normalizedBase}?`) ||
    link.startsWith(`${normalizedBase}#`)
  ) {
    return link;
  }
  return `${normalizedBase}${link}`;
}

export function publicUrl(siteBase: string, file: string): string {
  const normalizedBase = !siteBase || siteBase === "/" ? "" : siteBase.replace(/\/+$/, "");
  const path = file.startsWith("/") ? file : `/${file}`;
  if (!normalizedBase) return path;
  if (
    path === normalizedBase ||
    path.startsWith(`${normalizedBase}/`) ||
    path.startsWith(`${normalizedBase}?`) ||
    path.startsWith(`${normalizedBase}#`)
  ) {
    return path;
  }
  return `${normalizedBase}${path}`;
}

function splitSuffix(value: string): { pathname: string; suffix: string } {
  const match = /^([^?#]*)(.*)$/.exec(value);
  return { pathname: match?.[1] || "/", suffix: match?.[2] ?? "" };
}

/** Public path for an HTML page. `cleanUrls` adds a trailing slash; otherwise the path ends in `.html`. */
export function pagePublicPath(base: string, route: string, cleanUrls = true): string {
  const { pathname, suffix } = splitSuffix(route);
  let path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (path.length > 1) path = path.replace(/\/+$/, "");
  let href: string;
  if (!cleanUrls) {
    if (path === "/") href = "/index.html";
    else if (path.endsWith(".html")) href = path;
    else href = `${path}.html`;
  } else if (path === "/") {
    href = "/";
  } else {
    href = `${path}/`;
  }
  return publicUrl(base, `${href}${suffix}`);
}

/** Public path for a generated or static file. Never adds a slash after the filename. */
export function filePublicPath(base: string, file: string): string {
  const { pathname, suffix } = splitSuffix(file);
  let path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return publicUrl(base, `${path}${suffix}`);
}

export function absoluteFromPath(origin: string | undefined, publicPath: string): string {
  if (!origin) return publicPath;
  const normalized = origin.replace(/\/+$/, "");
  if (publicPath === "/") return `${normalized}/`;
  return `${normalized}${publicPath.startsWith("/") ? publicPath : `/${publicPath}`}`;
}

export function canonicalUrl(opts: {
  url?: string;
  base: string;
  route: string;
  cleanUrls?: boolean;
}): string {
  return absoluteFromPath(
    opts.url,
    pagePublicPath(opts.base, opts.route, opts.cleanUrls !== false),
  );
}

export function canonicalFileUrl(opts: { url?: string; base: string; file: string }): string {
  return absoluteFromPath(opts.url, filePublicPath(opts.base, opts.file));
}

/**
 * `site.url` is the origin. A legacy URL that already contains the project path is kept when
 * `site.base` is `/` or the same path. Differing paths are rejected so the prefix is applied once.
 */
export function resolveSiteAddress(input: { url?: string; base?: string }): ResolvedSiteAddress {
  const explicitBase = normalizeAddressBase(input.base ?? "/");
  if (!input.url) return { url: undefined, base: explicitBase };

  let parsed: URL;
  try {
    parsed = new URL(input.url);
  } catch {
    throw new Error(`site.url "${input.url}" is not an absolute URL.`);
  }
  if (parsed.search || parsed.hash) {
    throw new Error(
      `site.url "${input.url}" must be an origin or origin plus path, without a query or hash.`,
    );
  }
  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/") return { url: parsed.origin, base: explicitBase };

  const urlBase = normalizeAddressBase(pathname);
  if (explicitBase === "/" || explicitBase === urlBase) {
    return { url: parsed.origin, base: urlBase };
  }
  throw new SiteAddressConflictError(pathname, explicitBase);
}

function normalizeAddressBase(base: string): string {
  let value = base || "/";
  if (!value.startsWith("/")) value = `/${value}`;
  if (value !== "/" && value.endsWith("/")) value = value.replace(/\/+$/, "");
  return value;
}
