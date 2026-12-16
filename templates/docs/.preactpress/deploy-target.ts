export type OfficialDeployTarget = "pages" | "origin";

/** Confirmed production host. The Pages site path is the base, not this origin. */
export const PAGES_ORIGIN = "https://kamod-ch.github.io";
export const PAGES_BASE = "/preactpress/";

/**
 * Reserved example host from RFC 2606. It is not a registered PreactPress domain.
 * Use it only when PREACTPRESS_DEPLOY_TARGET=origin.
 */
export const ORIGIN_EXAMPLE = "https://preactpress.example";
export const ORIGIN_BASE = "/";

export interface OfficialDeploy {
  target: OfficialDeployTarget;
  url: string;
  base: string;
}

/** Production stays on GitHub Pages unless the env var explicitly selects origin. */
export function resolveOfficialDeploy(env: NodeJS.ProcessEnv = process.env): OfficialDeploy {
  const raw = env.PREACTPRESS_DEPLOY_TARGET ?? "pages";
  if (raw === "pages" || raw === "") {
    return { target: "pages", url: PAGES_ORIGIN, base: PAGES_BASE };
  }
  if (raw === "origin") {
    return { target: "origin", url: ORIGIN_EXAMPLE, base: ORIGIN_BASE };
  }
  throw new Error(
    `PREACTPRESS_DEPLOY_TARGET must be "pages" or "origin". Received ${JSON.stringify(raw)}. The published site stays on GitHub Pages.`,
  );
}
