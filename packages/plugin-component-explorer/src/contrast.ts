export interface ContrastResult {
  status: "measured" | "not-evaluated";
  ratio?: string;
  note: string;
}

function channels(value: string | undefined): [number, number, number] | undefined {
  if (!value) return undefined;
  const match = /^#([\da-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) return undefined;
  const hex = Number.parseInt(match[1], 16);
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: [number, number, number]): number {
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
}

/** Measure contrast for hex colors. Other values stay unevaluated and are not certified. */
export function describeContrast(foreground?: string, background?: string): ContrastResult {
  const fg = channels(foreground);
  const bg = channels(background);
  if (!fg || !bg) {
    return {
      status: "not-evaluated",
      note: "Not evaluated. One or both colors are missing or not a 6-digit hex value.",
    };
  }
  const lighter = Math.max(luminance(fg), luminance(bg));
  const darker = Math.min(luminance(fg), luminance(bg));
  const ratio = (lighter + 0.05) / (darker + 0.05);
  return {
    status: "measured",
    ratio: ratio.toFixed(2),
    note: "Measured contrast ratio. This is not a WCAG certification.",
  };
}
