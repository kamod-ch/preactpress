import { describe, expect, it } from "vitest";
import { parseFooterParts } from "../src/shared/footerLinks.js";

describe("parseFooterParts", () => {
  it("keeps plain footer text unchanged", () => {
    expect(parseFooterParts("Built with PreactPress.")).toEqual([
      { type: "text", value: "Built with PreactPress." },
    ]);
  });

  it("turns markdown links into footer anchors", () => {
    expect(
      parseFooterParts(
        "Made with [Preactpress](https://kamod-ch.github.io/preactpress/) and powered by [kamod.ch](https://kamod.ch)",
      ),
    ).toEqual([
      { type: "text", value: "Made with " },
      {
        type: "link",
        text: "Preactpress",
        href: "https://kamod-ch.github.io/preactpress/",
      },
      { type: "text", value: " and powered by " },
      { type: "link", text: "kamod.ch", href: "https://kamod.ch" },
    ]);
  });

  it("leaves unsafe markdown targets as plain text", () => {
    expect(parseFooterParts("See [x](javascript:alert)")).toEqual([
      { type: "text", value: "See " },
      { type: "text", value: "[x](javascript:alert)" },
    ]);
  });
});
