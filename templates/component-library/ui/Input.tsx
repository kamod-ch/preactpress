/** Text field. */
export function Input(props: { label?: string; placeholder?: string; disabled?: boolean }) {
  return (
    <label class="ui-input">
      {props.label ? <span>{props.label}</span> : null}
      <input placeholder={props.placeholder} disabled={props.disabled} />
    </label>
  );
}
