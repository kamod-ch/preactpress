import { defineConfig } from "@kamod-ch/preactpress/config";
import { componentExplorerPlugin } from "@preactpress/plugin-component-explorer";
import { designManifestPlugin } from "@preactpress/plugin-design-manifest";
import { demos } from "../ui/demos.ts";

export default defineConfig({
  srcExclude: ["README.md", "ui/**", "design/**"],
  site: {
    title: "Component library",
    description: "A small Preact UI kit documented with PreactPress.",
    lang: "en",
  },
  plugins: [
    designManifestPlugin({ manifest: "design/tokens.json" }),
    componentExplorerPlugin({
      packageName: "preactpress-component-library",
      libraryVersion: "0.1.0",
      designManifest: "design/tokens.json",
      exchangeFile: "design/exchange.json",
      demos,
    }),
  ],
  themeConfig: {
    outline: true,
    search: true,
    nav: [
      { text: "Overview", link: "/" },
      { text: "Components", link: "/components" },
      { text: "Add a component", link: "/guide/adding-a-component" },
    ],
    sidebar: [
      {
        text: "Start",
        items: [
          { text: "Overview", link: "/" },
          { text: "Add a component", link: "/guide/adding-a-component" },
        ],
      },
    ],
  },
});
