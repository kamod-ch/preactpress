import { describe, expect, it } from "vitest";
import {
  buildPrintHtml,
  pagesInSidebarOrder,
  renderHandbook,
  staticExample,
  type PrintPage,
} from "../src/index.js";

const pages: PrintPage[] = [
  {
    route: "/start",
    title: "Start",
    html: '<p>First chapter</p><div class="pp-playground"><button>Run</button></div>',
    anchors: ["start-here"],
  },
  { route: "/middle", title: "Middle", html: "<p>Middle chapter</p><pre><code>keep</code></pre>" },
  { route: "/end", title: "End", html: "<p>Last chapter</p>", anchors: ["finish"] },
  { route: "/draft", title: "Secret", html: "<p>Do not print</p>", draft: true },
  { route: "/soon", title: "Soon", html: "<p>Unreleased</p>", unreleased: true },
];

describe("pdf print", () => {
  it("orders a handbook, drops drafts, and checks anchors without a browser", async () => {
    const ordered = pagesInSidebarOrder(["/end", "/start", "/middle"], pages);
    expect(ordered.map((page) => page.route)).toEqual(["/end", "/start", "/middle"]);
    const html = buildPrintHtml({
      title: "Handbook",
      lang: "de",
      version: "3.3.3",
      pages: ordered,
    });
    expect(html).not.toContain("Do not print");
    expect(html).not.toContain("Unreleased");
    expect(html.indexOf("Last chapter")).toBeLessThan(html.indexOf("First chapter"));
    expect(html.indexOf("First chapter")).toBeLessThan(html.indexOf("Middle chapter"));
    expect(html).toContain('href="#end"');
    expect(html).toContain('id="start-here"');
    expect(html).toContain("Interactive example omitted");
    expect(staticExample(pages[0]?.html ?? "")).not.toContain("Run");
    expect(html).toContain("display: none");
    const rendered = await renderHandbook(
      { title: "Handbook", lang: "en", version: "1", pages: ordered },
      {
        pdf: async () => Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"),
        screenshot: async (_html, index) => Buffer.from(`page-${index}`),
      },
    );
    expect(rendered.pdf?.subarray(0, 4).toString()).toBe("%PDF");
    expect(rendered.pages.map((page) => page.toString())).toEqual(["page-0", "page-1", "page-2"]);
  });
});
