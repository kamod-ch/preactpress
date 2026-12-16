import { deflateSync } from "node:zlib";

const WIDTH = 1200;
const HEIGHT = 630;

const STROKES: Record<string, string> = {
  A: "1,12 6,0 11,12;3,7 9,7",
  B: "1,0 1,12 8,12 11,9 8,6 1,6 8,6 11,3 8,0 1,0",
  C: "11,2 8,0 2,0 0,3 0,9 2,12 8,12 11,10",
  D: "1,0 1,12 7,12 11,8 11,4 7,0 1,0",
  E: "11,0 1,0 1,12 11,12;1,6 8,6",
  F: "11,0 1,0 1,12;1,6 8,6",
  G: "11,2 8,0 2,0 0,3 0,9 2,12 9,12 11,9 11,6 6,6",
  H: "1,0 1,12;11,0 11,12;1,6 11,6",
  I: "6,0 6,12;3,0 9,0;3,12 9,12",
  J: "9,0 9,10 6,12 2,12 0,10",
  K: "1,0 1,12;11,0 1,6 11,12",
  L: "1,0 1,12 11,12",
  M: "0,12 0,0 6,6 12,0 12,12",
  N: "1,12 1,0 11,12 11,0",
  O: "2,0 10,0 12,3 12,9 10,12 2,12 0,9 0,3 2,0",
  P: "1,12 1,0 9,0 12,3 9,6 1,6",
  Q: "2,0 10,0 12,3 12,9 10,12 2,12 0,9 0,3 2,0;7,8 12,13",
  R: "1,12 1,0 9,0 12,3 9,6 1,6;6,6 12,12",
  S: "11,2 8,0 2,0 0,3 4,6 8,6 12,9 10,12 2,12 0,10",
  T: "0,0 12,0;6,0 6,12",
  U: "1,0 1,10 3,12 9,12 11,10 11,0",
  V: "0,0 6,12 12,0",
  W: "0,0 3,12 6,4 9,12 12,0",
  X: "0,0 12,12;12,0 0,12",
  Y: "0,0 6,6 12,0;6,6 6,12",
  Z: "0,0 12,0 0,12 12,12",
  "0": "2,0 10,0 12,3 12,9 10,12 2,12 0,9 0,3 2,0;2,10 10,2",
  "1": "4,2 6,0 6,12;3,12 9,12",
  "2": "0,2 2,0 10,0 12,2 12,5 0,12 12,12",
  "3": "0,1 10,0 12,3 8,6 12,9 10,12 0,11;4,6 8,6",
  "4": "8,0 8,12;0,8 12,8 8,0",
  "5": "12,0 1,0 1,6 10,6 12,9 10,12 1,12",
  "6": "12,2 8,0 2,0 0,4 0,10 2,12 10,12 12,9 10,6 0,6",
  "7": "0,0 12,0 4,12",
  "8": "2,0 10,0 12,3 10,6 2,6 0,3 2,0;2,6 0,9 2,12 10,12 12,9 10,6",
  "9": "2,12 10,12 12,8 12,2 10,0 2,0 0,3 2,6 12,6",
  " ": "",
  "-": "2,6 10,6",
  ".": "5,11 7,11 7,12 5,12 5,11",
  ":": "5,3 7,3;5,9 7,9",
};

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const value of buffer) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function setPixel(pixels: Uint8Array, x: number, y: number, color: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
  const offset = (y * WIDTH + x) * 3;
  pixels[offset] = color[0];
  pixels[offset + 1] = color[1];
  pixels[offset + 2] = color[2];
}

function line(
  pixels: Uint8Array,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: [number, number, number],
): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    setPixel(pixels, Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), color);
  }
}

function glyph(char: string): string {
  const upper = char.toUpperCase();
  if (upper === "Ä") return STROKES.A ?? "";
  if (upper === "Ö") return STROKES.O ?? "";
  if (upper === "Ü") return STROKES.U ?? "";
  if (char === "ß") return STROKES.B ?? "";
  return STROKES[upper] ?? STROKES["-"] ?? "";
}

function drawGlyph(
  pixels: Uint8Array,
  char: string,
  x: number,
  y: number,
  scale: number,
  color: [number, number, number],
): void {
  const parts = glyph(char).split(";");
  for (const part of parts) {
    const points = part
      .split(" ")
      .filter(Boolean)
      .map((pair) => pair.split(",").map(Number) as [number, number]);
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (!from || !to) continue;
      line(
        pixels,
        x + from[0] * scale,
        y + from[1] * scale,
        x + to[0] * scale,
        y + to[1] * scale,
        color,
      );
    }
  }
  if ("ÄÖÜäöü".includes(char)) {
    setPixel(pixels, x + 3 * scale, y - 3, color);
    setPixel(pixels, x + 8 * scale, y - 3, color);
  }
}

function drawText(
  pixels: Uint8Array,
  text: string,
  x: number,
  y: number,
  scale: number,
  color: [number, number, number],
  maxWidth: number,
): number {
  let cursorX = x;
  let cursorY = y;
  const advance = 14 * scale;
  const lineHeight = 18 * scale;
  for (const word of text.split(" ")) {
    const wordWidth = Math.max(word.length, 1) * advance;
    if (cursorX > x && cursorX + wordWidth > x + maxWidth) {
      cursorX = x;
      cursorY += lineHeight;
    }
    for (const char of word) {
      if (cursorX + advance > x + maxWidth) {
        cursorX = x;
        cursorY += lineHeight;
      }
      drawGlyph(pixels, char, cursorX, cursorY, scale, color);
      cursorX += advance;
    }
    cursorX += advance;
  }
  return cursorY + lineHeight;
}

export function renderOgPng(input: {
  title: string;
  project: string;
  subtitle?: string;
  version?: string;
  logo?: boolean;
}): Buffer {
  const pixels = new Uint8Array(WIDTH * HEIGHT * 3);
  pixels.fill(15);
  for (let i = 1; i < pixels.length; i += 3) pixels[i] = 23;
  for (let i = 2; i < pixels.length; i += 3) pixels[i] = 42;
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) setPixel(pixels, x, y, [56, 189, 248]);
  }
  const white: [number, number, number] = [248, 250, 252];
  const muted: [number, number, number] = [186, 204, 224];
  let y = 90;
  if (input.logo) {
    for (let row = 0; row < 64; row += 1) {
      for (let col = 0; col < 64; col += 1) setPixel(pixels, 80 + col, y + row, [56, 189, 248]);
    }
    y += 84;
  }
  y = drawText(pixels, input.project, 80, y, 2, muted, 1000);
  y = drawText(pixels, input.title, 80, y + 10, 3, white, 1000);
  if (input.subtitle) y = drawText(pixels, input.subtitle, 80, y + 8, 2, muted, 1000);
  if (input.version) drawText(pixels, input.version, 80, Math.max(y + 8, 540), 2, white, 1000);

  const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  for (let row = 0; row < HEIGHT; row += 1) {
    const start = row * (WIDTH * 3 + 1);
    raw[start] = 0;
    Buffer.from(pixels.buffer, pixels.byteOffset + row * WIDTH * 3, WIDTH * 3).copy(raw, start + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return png;
}

export function ogRelativePath(route: string, lang = "en"): string {
  const slug =
    route === "/" ? "index" : route.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9/_-]+/g, "-");
  return `og/${lang}/${slug}.png`;
}

export function pngSize(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
