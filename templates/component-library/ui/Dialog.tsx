import type { ComponentChildren } from "preact";

/** Dialog root. */
export function Dialog(props: { open?: boolean; children?: ComponentChildren }) {
  if (!props.open) return null;
  return (
    <div class="ui-dialog" role="dialog" aria-modal="true">
      {props.children}
    </div>
  );
}

/** Dialog panel. */
export function DialogContent(props: {
  presentation?: "default" | "sheet";
  children?: ComponentChildren;
}) {
  return (
    <div class={`ui-dialog-content ui-dialog-${props.presentation ?? "default"}`}>
      {props.children}
    </div>
  );
}

/** Dialog opener. */
export function DialogTrigger(props: { children?: ComponentChildren }) {
  return <button type="button">{props.children}</button>;
}
