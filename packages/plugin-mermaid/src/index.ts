import type { PreactPressPlugin } from "@kamod-ch/preactpress/config";
import { renderMermaidFenceHtml } from "./fence.js";

export interface MermaidPluginOptions {
  /** Language ids handled by this plugin. Defaults to `["mermaid"]`. */
  languages?: string[];
}

const MERMAID_FENCE_RE = /^([ \t]*```)[ \t]*mermaid[ \t]*$/gim;

/** Official PreactPress plugin for Mermaid diagram blocks. */
export function mermaidPlugin(options: MermaidPluginOptions = {}): PreactPressPlugin {
  const languages = new Set((options.languages ?? ["mermaid"]).map((lang) => lang.toLowerCase()));

  return {
    name: "preactpress:mermaid",
    client: "@preactpress/plugin-mermaid/client",
    transformMarkdown(source) {
      return source.replace(MERMAID_FENCE_RE, "$1mermaid");
    },
    transformFence(lang, code) {
      if (!languages.has(lang.toLowerCase())) return undefined;
      return renderMermaidFenceHtml(code);
    },
    renderAiComponent(input) {
      if (input.name !== "Mermaid") return undefined;
      const chart = input.attributes.chart ?? input.attributes.code ?? input.children;
      if (!chart) return "Mermaid diagram is missing.";
      return ["```mermaid", chart.replace(/\n$/, ""), "```"].join("\n");
    },
  };
}

export { renderMermaidFenceHtml } from "./fence.js";
