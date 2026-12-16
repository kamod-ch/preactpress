/** @jsx h */
import { h } from "preact";
import { siteHref } from "./siteHref.ts";

const demoVideo = import.meta.env.VITE_PREACTPRESS_DEMO_VIDEO as string | undefined;
const demoVideoSrc = demoVideo ? siteHref(demoVideo) : "";

const actions = [
  {
    text: "Get started",
    href: "/guide/getting-started",
    theme: "brand",
    event: "install",
  },
  {
    text: "Try in browser",
    href: "/examples/playground",
    theme: "alt",
    event: "example",
  },
  {
    text: "Component explorer",
    href: "/guide/plugin-component-explorer",
    theme: "ghost",
  },
  {
    text: "GitHub",
    href: "https://github.com/kamod-ch/preactpress",
    theme: "ghost",
    external: true,
  },
];

export default function MarketingHero() {
  return (
    <section class="pp-mkt-hero" aria-labelledby="preactpress-hero-title">
      <div class="pp-mkt-hero-copy">
        <p class="pp-mkt-eyebrow">PreactPress</p>
        <h1 id="preactpress-hero-title">Build documentation that understands your code.</h1>
        <p class="pp-mkt-hero-lead">
          Write a Preact component once. The page renders it, the props stay in the source, and the
          markdown export keeps a static stand-in for agents.
        </p>
        <div class="pp-mkt-actions">
          {actions.map((action) => (
            <a
              class={`pp-mkt-button pp-mkt-button-${action.theme}`}
              data-pp-event={"event" in action ? action.event : undefined}
              href={siteHref(action.href)}
              key={action.text}
              rel={action.external ? "noopener noreferrer" : undefined}
              target={action.external ? "_blank" : undefined}
            >
              {action.text}
            </a>
          ))}
        </div>
      </div>
      {demoVideoSrc ? (
        <figure class="pp-mkt-hero-panel pp-mkt-hero-video-wrap">
          <video
            class="pp-mkt-hero-video"
            src={demoVideoSrc}
            controls
            playsInline
            preload="metadata"
            width={960}
            height={540}
          >
            Your browser does not support embedded video.{" "}
            <a href={demoVideoSrc}>Download PreactPress in 30 seconds (MP4)</a>
          </video>
          <figcaption class="pp-mkt-hero-video-caption">PreactPress in 30 seconds</figcaption>
        </figure>
      ) : null}
    </section>
  );
}
