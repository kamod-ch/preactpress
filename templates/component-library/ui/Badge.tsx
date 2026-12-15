import type { ComponentChildren } from "preact";

export type BadgeTone = "neutral" | "info";

/** Status badge. */
export function Badge(props: { tone?: BadgeTone; children?: ComponentChildren }) {
  return <span class={`ui-badge ui-badge-${props.tone ?? "neutral"}`}>{props.children}</span>;
}
