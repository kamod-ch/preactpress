/** @jsx h */
import { h } from "preact";
import { siteHref } from "./siteHref.ts";

const references = [
  {
    name: "This documentation site",
    description: "Built from templates/docs in the PreactPress repository.",
    href: "/guide/what-is-preactpress",
    external: false,
  },
  {
    name: "Kamod UI docs",
    description:
      "The docs package in the Kamod UI workspace depends on @kamod-ch/preactpress and runs preactpress build. This page does not claim a live-site audit.",
    href: "https://github.com/kamod-ch/kamod-ui",
    external: true,
  },
  {
    name: "PreactPress repository",
    description: "Source, issues, and the starter templates.",
    href: "https://github.com/kamod-ch/preactpress",
    external: true,
  },
];

export default function References() {
  return (
    <section class="pp-mkt-section pp-mkt-references" aria-labelledby="references-title">
      <div class="pp-mkt-section-heading">
        <p class="pp-mkt-eyebrow">References</p>
        <h2 id="references-title">Where this repository can show its own use</h2>
        <p>
          Only projects checked in this workspace are listed. Other sites are not implied customers.
        </p>
      </div>
      <div class="pp-mkt-reference-list">
        {references.map((reference) => (
          <a
            class="pp-mkt-reference"
            href={reference.external ? reference.href : siteHref(reference.href)}
            key={reference.name}
            rel={reference.external ? "noopener noreferrer" : undefined}
            target={reference.external ? "_blank" : undefined}
          >
            <span>
              <strong>{reference.name}</strong>
              <small>{reference.description}</small>
            </span>
            <span aria-hidden="true">Open</span>
          </a>
        ))}
      </div>
    </section>
  );
}
