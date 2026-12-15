import { expect, test } from "vitest";
import { selectSearchHits } from "../src/client/searchScore.ts";

test("prop search points at rendered ids and keeps versions apart", () => {
  const entries = [
    {
      route: "/components/button",
      version: "1.0.0",
      title: "Button",
      tags: ["Button", "Button.variant", "Button.children"],
      sections: [
        { id: "prop-variant", text: "Button.variant" },
        { id: "prop-children", text: "Button.children" },
      ],
    },
    {
      route: "/components/card",
      version: "1.0.0",
      title: "Card",
      tags: ["Card", "Card.children"],
      sections: [{ id: "prop-children", text: "Card.children" }],
    },
    {
      route: "/components/dialogcontent",
      version: "1.0.0",
      title: "DialogContent",
      tags: ["DialogContent"],
      sections: [],
    },
    {
      route: "/components/button",
      version: "2.0.0",
      title: "Button",
      tags: ["Button", "Button.variant"],
      sections: [{ id: "prop-variant", text: "Button.variant" }],
    },
  ];
  const variant = selectSearchHits(entries, "Button.variant", undefined, "1.0.0");
  expect(
    variant.some((hit) => hit.route === "/components/button" && hit.hash === "prop-variant"),
  ).toBe(true);
  expect(variant.some((hit) => hit.route === "/components/card")).toBe(false);
  expect(selectSearchHits(entries, "Button.missing")).toEqual([]);
  const children = selectSearchHits(entries, "Button.children");
  expect(children.some((hit) => hit.route === "/components/button")).toBe(true);
  expect(children.some((hit) => hit.route === "/components/card")).toBe(false);
  const sameName = selectSearchHits(entries, "children");
  expect(
    sameName
      .filter((hit) => hit.hash === "prop-children")
      .map((hit) => hit.route)
      .sort(),
  ).toEqual(["/components/button", "/components/card"]);
  expect(
    selectSearchHits(entries, "DialogContent").some(
      (hit) => hit.route === "/components/dialogcontent",
    ),
  ).toBe(true);
  expect(
    selectSearchHits(entries, "Button.variant", undefined, "2.0.0").every(
      (hit) => hit.route === "/components/button",
    ),
  ).toBe(true);
});
