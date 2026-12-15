export const MIN_BUNDLE_BYTES = 64;
const BLOCK_SEPARATOR = "\n\n---\n\n";

export interface DocumentationBlock {
  route: string;
  text: string;
}

export interface BundleSplitError {
  route: string;
  bytes: number;
  limit: number;
  message: string;
}

export interface BundleSplitResult {
  bundles: string[];
  warning?: string;
  errors: BundleSplitError[];
}

function byteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

function splitError(route: string, bytes: number, limit: number, detail: string): BundleSplitError {
  return {
    route,
    bytes,
    limit,
    message: `${detail} Route ${route} is ${bytes} UTF-8 bytes; the configured limit is ${limit} bytes.`,
  };
}

export function renderDocumentation(blocks: DocumentationBlock[]): string {
  if (blocks.length === 0) return "\n";
  return `${blocks.map((block) => block.text).join(BLOCK_SEPARATOR)}\n`;
}

export function splitDocumentationBlocks(
  blocks: DocumentationBlock[],
  maxBytes: number,
): BundleSplitResult {
  if (!Number.isFinite(maxBytes) || maxBytes < MIN_BUNDLE_BYTES) {
    return {
      bundles: [],
      errors: [
        splitError(
          blocks[0]?.route ?? "(empty)",
          0,
          maxBytes,
          `Bundle limit is too small to hold a documentation block (minimum ${MIN_BUNDLE_BYTES} bytes).`,
        ),
      ],
    };
  }

  if (blocks.length === 0) {
    return { bundles: ["\n"], errors: [] };
  }

  const pieces: DocumentationBlock[] = [];
  const errors: BundleSplitError[] = [];
  for (const block of blocks) {
    const split = splitOversizedBlock(block, maxBytes);
    pieces.push(...split.pieces);
    errors.push(...split.errors);
  }
  if (errors.length > 0) {
    return { bundles: [], errors, warning: errors.map((entry) => entry.message).join(" ") };
  }

  const bundles: string[] = [];
  let current: DocumentationBlock[] = [];
  const flush = (): void => {
    if (current.length === 0) return;
    bundles.push(renderDocumentation(current));
    current = [];
  };

  for (const piece of pieces) {
    const rendered = renderDocumentation([...current, piece]);
    if (current.length > 0 && byteLength(rendered) > maxBytes) flush();
    current.push(piece);
  }
  flush();

  const warning =
    bundles.length > 1
      ? `llms-full.txt is ${byteLength(renderDocumentation(blocks))} bytes; split into ${bundles.length} bundle(s) (limit ${maxBytes} bytes).`
      : undefined;
  return { bundles, warning, errors: [] };
}

function splitOversizedBlock(
  block: DocumentationBlock,
  maxBytes: number,
): { pieces: DocumentationBlock[]; errors: BundleSplitError[] } {
  if (byteLength(`${block.text}\n`) <= maxBytes) return { pieces: [block], errors: [] };

  const { frontmatter, body } = splitFrontmatter(block.text);
  const segments = splitMarkdownSegments(body);
  const pieces: DocumentationBlock[] = [];
  let pending: string[] = [];
  let part = 1;

  const renderPending = (): DocumentationBlock | undefined => {
    if (pending.length === 0) return undefined;
    const text = renderPart(frontmatter, pending.join("\n\n"), part, block.route);
    pending = [];
    part += 1;
    return { route: block.route, text };
  };

  for (const segment of segments) {
    const candidate = [...pending, segment];
    const text = renderPart(frontmatter, candidate.join("\n\n"), part, block.route);
    if (byteLength(`${text}\n`) <= maxBytes) {
      pending = candidate;
      continue;
    }
    const flushed = renderPending();
    if (flushed) pieces.push(flushed);
    const alone = renderPart(frontmatter, segment, part, block.route);
    if (byteLength(`${alone}\n`) <= maxBytes) {
      pending = [segment];
      continue;
    }
    const lines = splitUnfencedLines(segment);
    if (!lines) {
      return {
        pieces: [],
        errors: [
          splitError(
            block.route,
            byteLength(`${alone}\n`),
            maxBytes,
            "An unsplittable block exceeds the bundle limit.",
          ),
        ],
      };
    }
    let linePending: string[] = [];
    for (const line of lines) {
      const lineText = renderPart(
        frontmatter,
        [...linePending, line].join("\n"),
        part,
        block.route,
      );
      if (linePending.length > 0 && byteLength(`${lineText}\n`) > maxBytes) {
        const text = renderPart(frontmatter, linePending.join("\n"), part, block.route);
        pieces.push({ route: block.route, text });
        part += 1;
        linePending = [];
      }
      const single = renderPart(frontmatter, line, part, block.route);
      if (byteLength(`${single}\n`) > maxBytes) {
        return {
          pieces: [],
          errors: [
            splitError(
              block.route,
              byteLength(`${single}\n`),
              maxBytes,
              "An unsplittable block exceeds the bundle limit.",
            ),
          ],
        };
      }
      linePending.push(line);
    }
    if (linePending.length > 0) pending = [linePending.join("\n")];
  }

  const tail = renderPending();
  if (tail) pieces.push(tail);
  return { pieces, errors: [] };
}

function renderPart(frontmatter: string, body: string, part: number, route: string): string {
  const meta = frontmatter
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line && !line.startsWith("part:") && !line.startsWith("continues:"));
  if (part > 1) {
    meta.push(`part: ${part}`);
    meta.push(`continues: ${route}`);
  }
  const trimmed = body.replace(/^\n+/, "").replace(/\n+$/, "");
  if (meta.length === 0) return trimmed;
  return `---\n${meta.join("\n")}\n---\n\n${trimmed}`;
}

function splitFrontmatter(text: string): { frontmatter: string; body: string } {
  if (!text.startsWith("---\n")) return { frontmatter: "", body: text };
  const end = text.indexOf("\n---\n", 4);
  if (end === -1) return { frontmatter: "", body: text };
  return { frontmatter: text.slice(4, end), body: text.slice(end + 5) };
}

function splitMarkdownSegments(body: string): string[] {
  const lines = body.split("\n");
  const segments: string[] = [];
  let current: string[] = [];
  let fence: string | null = null;
  const flush = (): void => {
    if (current.every((line) => line.trim() === "")) {
      current = [];
      return;
    }
    segments.push(current.join("\n").replace(/\n+$/, ""));
    current = [];
  };

  for (const line of lines) {
    if (fence) {
      current.push(line);
      if (line.trim().startsWith(fence)) fence = null;
      continue;
    }
    const fenceMatch = /^(```+|~~~+)/.exec(line.trim());
    if (fenceMatch) {
      if (current.some((item) => item.trim() !== "")) flush();
      fence = fenceMatch[1];
      current.push(line);
      continue;
    }
    if (/^#{1,6}\s/.test(line) && current.some((item) => item.trim() !== "")) flush();
    if (line.trim() === "" && current.some((item) => item.trim() !== "")) {
      flush();
      continue;
    }
    current.push(line);
  }
  flush();
  return segments;
}

function splitUnfencedLines(segment: string): string[] | null {
  const lines = segment.split("\n");
  let fence = false;
  for (const line of lines) {
    if (/^(```+|~~~+)/.test(line.trim())) fence = !fence;
  }
  if (fence || lines.some((line) => /^(```+|~~~+)/.test(line.trim()))) return null;
  return lines;
}
