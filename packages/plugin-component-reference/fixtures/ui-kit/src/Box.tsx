/** Generic container whose value type stays unresolved. */
export function Box<T>(props: { value: T; label?: string }) {
  return props.label ?? null;
}
