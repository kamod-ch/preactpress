export interface ExplorerControl {
  name: string;
  kind: "boolean" | "union" | "number" | "text";
  options?: string[];
  defaultPresent?: boolean;
  defaultValue?: string;
  slot?: boolean;
}

export interface ControlState {
  present: boolean;
  value: string;
}

export interface ExplorerPreview {
  classProp?: string;
  textProp?: string;
  textMode?: "text" | "attribute";
  booleanAttrs?: string[];
}

export interface ExplorerA11y {
  keyboard?: string;
  aria?: string;
  focus?: string;
  slots?: string;
}

export interface ExplorerDemo {
  id: string;
  title?: string;
  importSource: string;
  exportName: string;
  exampleHtml: string;
  source: string;
  controls: ExplorerControl[];
  preview?: ExplorerPreview;
  dialog?: boolean;
  a11y?: ExplorerA11y;
}

export function initialControlState(
  controls: readonly ExplorerControl[],
): Record<string, ControlState> {
  const state: Record<string, ControlState> = {};
  for (const control of controls) {
    state[control.name] = {
      present: control.defaultPresent ?? control.defaultValue !== undefined,
      value: control.defaultValue ?? (control.kind === "boolean" ? "false" : ""),
    };
  }
  return state;
}

export function isDefaultControl(control: ExplorerControl, state: ControlState): boolean {
  const initial = initialControlState([control])[control.name]!;
  return state.present === initial.present && state.value === initial.value;
}

/** Build TSX from control state. Omitted, false, and empty string stay distinct. */
export function buildExplorerTsx(
  demo: Pick<ExplorerDemo, "exportName" | "importSource" | "controls">,
  state: Record<string, ControlState>,
  options: { hideDefaults?: boolean } = {},
): string {
  const attrs: string[] = [];
  let children = "";
  let hasChildren = false;
  for (const control of demo.controls) {
    const current = state[control.name] ?? { present: false, value: "" };
    if (options.hideDefaults && isDefaultControl(control, current)) continue;
    if (!current.present) continue;
    if (control.slot || control.name === "children") {
      children = current.value;
      hasChildren = true;
      continue;
    }
    if (control.kind === "boolean") {
      attrs.push(current.value === "true" ? control.name : `${control.name}={false}`);
      continue;
    }
    if (control.kind === "number") {
      if (current.value.trim() === "") continue;
      attrs.push(`${control.name}={${current.value}}`);
      continue;
    }
    attrs.push(`${control.name}=${JSON.stringify(current.value)}`);
  }
  const open = `<${demo.exportName}${attrs.length ? ` ${attrs.join(" ")}` : ""}>`;
  const close = `</${demo.exportName}>`;
  const body = hasChildren ? `${open}${children}${close}` : `${open.slice(0, -1)} />`;
  return `import { ${demo.exportName} } from ${JSON.stringify(demo.importSource)};\n\nexport function Example() {\n  return ${body};\n}\n`;
}

/** Free playground edits do not write back into controls. */
export function controlStateAfterPlaygroundEdit(
  state: Record<string, ControlState>,
): Record<string, ControlState> {
  return state;
}
