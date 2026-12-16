import { defineConfig } from "@kamod-ch/preactpress/config";
import { analyticsPlugin } from "../../../../packages/plugin-analytics/dist/index.js";
import { feedbackPlugin } from "../../../../packages/plugin-feedback/dist/index.js";

export default defineConfig({
  srcDir: ".",
  markdown: { html: true },
  site: {
    title: "Widget fixture",
    description: "Analytics and feedback under a subpath",
    lang: "en",
  },
  themeConfig: {
    nav: [{ text: "Guide", link: "/guide" }],
  },
  plugins: [
    analyticsPlugin({
      provider: "matomo",
      enabled: true,
      consent: true,
      siteId: "1",
      url: "https://matomo.example.test",
    }),
    feedbackPlugin(),
  ],
});
