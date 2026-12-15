import type { ComponentChildren } from "preact";

/** Titled surface. */
export function Card(props: { title?: string; children?: ComponentChildren }) {
  return (
    <section class="ui-card">
      {props.title ? <h3>{props.title}</h3> : null}
      {props.children}
    </section>
  );
}
