import type { ComponentChildren } from "preact";

export type ButtonVariant = "default" | "outline" | "ghost";

/** Action button. */
export function Button(props: {
  variant?: ButtonVariant;
  disabled?: boolean;
  children?: ComponentChildren;
}) {
  const variant = props.variant ?? "default";
  return (
    <button type="button" class={`ui-button ui-button-${variant}`} disabled={props.disabled}>
      {props.children}
    </button>
  );
}
