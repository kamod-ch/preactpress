import { render } from "preact";
import { useState } from "preact/hooks";
import { describeContrast } from "./contrast.js";
import type { ExplorerModel } from "./render.js";
import {
  buildExplorerTsx,
  initialControlState,
  type ControlState,
  type ExplorerControl,
} from "./state.js";

function applyPreview(
  stage: HTMLElement,
  model: ExplorerModel,
  state: Record<string, ControlState>,
): void {
  const target = stage.querySelector<HTMLElement>("[data-pp-explorer-preview]");
  if (!target || !model.preview) return;
  const { classProp, textProp, textMode, booleanAttrs } = model.preview;
  if (classProp) {
    const current = state[classProp];
    if (current?.present && current.value) target.dataset[classProp] = current.value;
    else delete target.dataset[classProp];
  }
  if (textProp) {
    const current = state[textProp];
    if (textMode === "attribute") {
      if (current?.present) target.setAttribute(textProp, current.value);
      else target.removeAttribute(textProp);
    } else if (current?.present) target.textContent = current.value;
  }
  for (const name of booleanAttrs ?? []) {
    const current = state[name];
    if (current?.present && current.value === "true") target.setAttribute(name, "");
    else target.removeAttribute(name);
  }
}

function tokenFor(model: ExplorerModel, suffix: string, mode: string) {
  return model.tokens.find(
    (token) =>
      token.id.endsWith(suffix) &&
      token.value &&
      !token.missing &&
      (token.mode === mode || token.mode === undefined),
  );
}

function applyTheme(section: HTMLElement, model: ExplorerModel, mode: string): void {
  const stage = section.querySelector<HTMLElement>(".pp-explorer-stage");
  if (!stage) return;
  stage.dataset.theme = mode;
  const background = tokenFor(model, "background", mode);
  const foreground = tokenFor(model, "foreground", mode);
  if (background?.value?.startsWith("#"))
    stage.style.setProperty("--pp-explorer-bg", background.value);
  if (foreground?.value?.startsWith("#"))
    stage.style.setProperty("--pp-explorer-fg", foreground.value);
  const contrast = section.querySelector<HTMLElement>("[data-pp-explorer-contrast]");
  if (!contrast) return;
  const result = describeContrast(foreground?.value, background?.value);
  contrast.textContent = result.ratio ? `${result.note} ${result.ratio}:1.` : result.note;
}

function publish(
  section: HTMLElement,
  model: ExplorerModel,
  state: Record<string, ControlState>,
  hideDefaults: boolean,
): void {
  const tsx = buildExplorerTsx(model, state, { hideDefaults });
  const code = section.querySelector<HTMLElement>("[data-pp-explorer-tsx] code");
  if (code) code.textContent = tsx;
  const stage = section.querySelector<HTMLElement>(".pp-explorer-stage");
  if (stage) applyPreview(stage, model, state);
  const slot = section.querySelector<HTMLTextAreaElement>("[data-pp-explorer-playground]");
  if (slot) slot.value = tsx;
  section.dispatchEvent(
    new CustomEvent("pp-explorer-handoff", { bubbles: true, detail: { source: tsx } }),
  );
}

function Choice(props: {
  control: ExplorerControl;
  state: ControlState;
  idPrefix: string;
  onChange: (state: ControlState) => void;
}) {
  const options =
    props.control.kind === "boolean" ? ["true", "false"] : (props.control.options ?? []);
  const id = `${props.idPrefix}-${props.control.name}`;
  return (
    <span class="pp-explorer-field">
      <label for={id}>{props.control.name}</label>
      <select
        id={id}
        value={props.state.present ? props.state.value : ""}
        onChange={(event) => {
          const value = event.currentTarget.value;
          props.onChange({ present: value !== "", value });
        }}
      >
        <option value="">omit</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </span>
  );
}

function TextControl(props: {
  control: ExplorerControl;
  state: ControlState;
  idPrefix: string;
  onChange: (state: ControlState) => void;
}) {
  const id = `${props.idPrefix}-${props.control.name}`;
  if (props.control.kind === "number") {
    return (
      <span class="pp-explorer-field">
        <label for={id}>{props.control.name}</label>
        <input
          id={id}
          type="number"
          value={props.state.present ? props.state.value : ""}
          onInput={(event) => {
            const value = event.currentTarget.value;
            props.onChange({ present: value.trim() !== "", value });
          }}
        />
      </span>
    );
  }
  const includeId = `${id}-include`;
  return (
    <span class="pp-explorer-text">
      <span class="pp-explorer-field">
        <label for={id}>{props.control.name}</label>
        <input
          id={id}
          type="text"
          value={props.state.value}
          onInput={(event) =>
            props.onChange({ present: props.state.present, value: event.currentTarget.value })
          }
        />
      </span>
      <span class="pp-explorer-field">
        <input
          id={includeId}
          type="checkbox"
          checked={props.state.present}
          onChange={(event) =>
            props.onChange({ present: event.currentTarget.checked, value: props.state.value })
          }
        />
        <label for={includeId}>{`Include ${props.control.name}`}</label>
      </span>
    </span>
  );
}

function ExplorerControls(props: {
  model: ExplorerModel;
  onUpdate: (state: Record<string, ControlState>, hideDefaults: boolean) => void;
  onTheme: (mode: string) => void;
  onState: (state: string) => void;
}) {
  const [values, setValues] = useState(() => initialControlState(props.model.controls));
  const [hideDefaults, setHideDefaults] = useState(false);
  const idPrefix = `pp-live-${props.model.id}`;
  function update(next: Record<string, ControlState>, hide = hideDefaults) {
    setValues(next);
    props.onUpdate(next, hide);
  }
  return (
    <div class="pp-explorer-controls">
      {props.model.controls.map((control) => {
        const current = values[control.name] ?? { present: false, value: "" };
        const change = (next: ControlState) => update({ ...values, [control.name]: next });
        return control.kind === "boolean" || control.kind === "union" ? (
          <Choice
            key={control.name}
            idPrefix={idPrefix}
            control={control}
            state={current}
            onChange={change}
          />
        ) : (
          <TextControl
            key={control.name}
            idPrefix={idPrefix}
            control={control}
            state={current}
            onChange={change}
          />
        );
      })}
      <label>
        <input
          type="checkbox"
          checked={hideDefaults}
          onChange={(event) => {
            setHideDefaults(event.currentTarget.checked);
            props.onUpdate(values, event.currentTarget.checked);
          }}
        />
        Hide default props
      </label>
      <button
        type="button"
        onClick={() =>
          navigator.clipboard?.writeText(buildExplorerTsx(props.model, values, { hideDefaults }))
        }
      >
        Copy example
      </button>
      <button
        type="button"
        onClick={() => {
          setHideDefaults(false);
          update(initialControlState(props.model.controls), false);
        }}
      >
        Reset
      </button>
      {props.model.themes.map((mode) => (
        <button key={mode} type="button" onClick={() => props.onTheme(mode)}>
          {`${mode[0]?.toUpperCase() ?? ""}${mode.slice(1)} theme`}
        </button>
      ))}
      {props.model.states.map((mode) => (
        <button key={mode} type="button" onClick={() => props.onState(mode)}>
          {`State ${mode}`}
        </button>
      ))}
      <button type="button" onClick={() => props.onUpdate(values, hideDefaults)}>
        Send to playground
      </button>
    </div>
  );
}

function bindDialog(section: HTMLElement): void {
  const open = section.querySelector<HTMLButtonElement>("[data-pp-dialog-open]");
  const dialog = section.querySelector<HTMLDialogElement>("dialog");
  const close = section.querySelector<HTMLButtonElement>("[data-pp-dialog-close]");
  if (!open || !dialog || !close) return;
  open.addEventListener("click", () => dialog.showModal());
  close.addEventListener("click", () => {
    dialog.close();
    open.focus();
  });
  dialog.addEventListener("close", () => open.focus());
}

function bindTabs(section: HTMLElement): void {
  const tabs = [...section.querySelectorAll<HTMLElement>('[role="tab"]')];
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const offset = event.key === "ArrowRight" ? 1 : tabs.length - 1;
      tabs[(index + offset) % tabs.length]?.focus();
    });
  }
}

/** Mount one independent control tree per explorer section. */
export function mountExplorers(root: ParentNode): void {
  for (const section of root.querySelectorAll<HTMLElement>("[data-pp-explorer]")) {
    if (section.dataset.ppExplorerReady === "true") continue;
    const raw = section.querySelector(".pp-explorer-model")?.textContent;
    if (!raw) continue;
    const model = JSON.parse(raw) as ExplorerModel;
    const mount = section.querySelector<HTMLElement>("[data-pp-explorer-mount]");
    if (!mount) continue;
    section.dataset.ppExplorerReady = "true";
    mount.replaceChildren();
    render(
      <ExplorerControls
        model={model}
        onUpdate={(state, hideDefaults) => publish(section, model, state, hideDefaults)}
        onTheme={(mode) => applyTheme(section, model, mode)}
        onState={(mode) => {
          const stage = section.querySelector<HTMLElement>(".pp-explorer-stage");
          if (stage) stage.dataset.state = mode;
        }}
      />,
      mount,
    );
    bindDialog(section);
    bindTabs(section);
    applyTheme(
      section,
      model,
      section.querySelector<HTMLElement>(".pp-explorer-stage")?.dataset.theme || "light",
    );
  }
}
