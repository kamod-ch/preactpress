function clientEntry(): string {
  return new URL("./client.js", import.meta.url).pathname;
}

export type AnalyticsEventName = "pageview" | "entry" | "install" | "example";

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  route: string;
}

export interface AnalyticsConfig {
  provider: "matomo" | "plausible" | "kamod";
  enabled?: boolean;
  consent?: boolean;
  siteId?: string;
  url?: string;
}

export interface TrackingAdapter {
  name: AnalyticsConfig["provider"];
  /**
   * Absolute request URL, or undefined when the event must not leave the browser.
   * Implementations must not include search text, private query parameters, or a user id.
   */
  request(event: AnalyticsEvent): string | undefined;
}

export function publicRoute(input: string): string {
  const route = input.split("#")[0]?.split("?")[0] ?? "/";
  if (!route.startsWith("/")) return `/${route}`;
  return route;
}

export function matomoAdapter(config: AnalyticsConfig): TrackingAdapter {
  return {
    name: "matomo",
    request(event) {
      if (config.enabled !== true || config.consent !== true) return undefined;
      if (!config.url || !config.siteId) return undefined;
      const endpoint = new URL(
        "/matomo.php",
        config.url.endsWith("/") ? config.url : `${config.url}/`,
      );
      endpoint.searchParams.set("idsite", config.siteId);
      endpoint.searchParams.set("rec", "1");
      endpoint.searchParams.set("url", publicRoute(event.route));
      endpoint.searchParams.set("action_name", event.name);
      return endpoint.toString();
    },
  };
}

/**
 * Plausible and Kamod Tracking are named here so sites can target the same event model.
 * Their HTTP APIs were not verified for this package, so neither adapter sends a request.
 */
export function unverifiedAdapter(name: "plausible" | "kamod"): TrackingAdapter {
  return { name, request: () => undefined };
}

export function createAdapter(config: AnalyticsConfig): TrackingAdapter {
  if (config.provider === "matomo") return matomoAdapter(config);
  return unverifiedAdapter(config.provider);
}

export interface Tracker {
  requests: string[];
  page(route: string): Promise<void>;
  event(name: Exclude<AnalyticsEventName, "pageview">, route: string): Promise<void>;
}

export function createTracker(
  adapter: TrackingAdapter,
  send: (url: string) => Promise<void> = async () => undefined,
): Tracker {
  const requests: string[] = [];
  let lastRoute = "";
  let entered = false;
  async function deliver(url: string): Promise<void> {
    requests.push(url);
    try {
      await send(url);
    } catch (error) {
      requests.pop();
      throw error;
    }
  }
  async function emit(event: AnalyticsEvent, dedupe: boolean): Promise<void> {
    const route = publicRoute(event.route);
    if (dedupe && route === lastRoute) return;
    const url = adapter.request({ ...event, route });
    if (!url) return;
    if (dedupe && !entered) {
      const entry = adapter.request({ name: "entry", route });
      if (entry) {
        try {
          await deliver(entry);
        } catch {
          // A failed entry must not drop the pageview.
        }
      }
      entered = true;
    }
    if (dedupe) lastRoute = route;
    await deliver(url);
  }
  return {
    requests,
    page: (route) => emit({ name: "pageview", route }, true),
    event: (name, route) => emit({ name, route }, false),
  };
}

export function analyticsPlugin(config: AnalyticsConfig) {
  const adapter = createAdapter(config);
  const publicConfig = {
    provider: config.provider,
    enabled: config.enabled === true,
    consent: config.consent === true,
    siteId: config.siteId,
    url: config.url,
  };
  return {
    name: "preactpress:analytics",
    cacheKey: JSON.stringify(publicConfig),
    client: clientEntry(),
    extendHead() {
      return [
        ["script", { id: "pp-analytics", type: "application/json" }, JSON.stringify(publicConfig)],
      ] as Array<[string, Record<string, string>, string]>;
    },
    adapter,
  };
}
