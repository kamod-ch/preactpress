import { defineConfig } from "@kamod-ch/preactpress/config";

export default defineConfig({
  srcExclude: ["README.md"],
  site: {
    title: "Documentation",
    description: "A short project guide.",
    lang: "en",
  },
  themeConfig: {
    outline: true,
    search: true,
    nav: [
      { text: "Getting Started", link: "/guide/getting-started" },
      { text: "MDX", link: "/demo" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Getting Started", link: "/guide/getting-started" },
          { text: "MDX demo", link: "/demo" },
        ],
      },
    ],
  },
});
