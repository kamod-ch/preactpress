import { createAdapter, createTracker, publicRoute, type AnalyticsConfig } from "./index.js";

interface AnalyticsWindow extends Window {
  __ppAnalyticsTracker?: ReturnType<typeof createTracker>;
}

function readConfig(): AnalyticsConfig | undefined {
  const node = document.getElementById("pp-analytics");
  if (!node?.textContent) return undefined;
  return JSON.parse(node.textContent) as AnalyticsConfig;
}

export function enhanceContent(): void {
  const config = readConfig();
  if (!config?.enabled || !config.consent) return;
  const scope = window as AnalyticsWindow;
  const tracker =
    scope.__ppAnalyticsTracker ??
    createTracker(createAdapter(config), async (url) => {
      await fetch(url, { method: "GET", keepalive: true });
    });
  scope.__ppAnalyticsTracker = tracker;
  const route = publicRoute(`${location.pathname}${location.search}`);
  void tracker.page(route).catch(() => undefined);
  if (document.documentElement.dataset.ppAnalyticsBound === "true") return;
  document.documentElement.dataset.ppAnalyticsBound = "true";
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const control = target.closest("[data-pp-event]");
    const name = control?.getAttribute("data-pp-event");
    if (name === "install" || name === "example") {
      void tracker.event(name, publicRoute(location.pathname));
    }
  });
}
