/** MCP revision 2024-11-05, Content-Length framing. This package does not depend on an SDK. */

export const MCP_PROTOCOL_VERSION = "2024-11-05";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: number | string;
  method: string;
  params?: Record<string, unknown>;
}

export function encodeFrame(message: unknown): string {
  const body = JSON.stringify(message);
  return `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
}

export function parseFrames(buffer: string): { messages: unknown[]; rest: string } {
  const messages: unknown[] = [];
  let rest = buffer;
  while (rest.length > 0) {
    const headerEnd = rest.indexOf("\r\n\r\n");
    if (headerEnd === -1) break;
    const header = rest.slice(0, headerEnd);
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) break;
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (Buffer.byteLength(rest.slice(start)) < length) break;
    const body = Buffer.from(rest.slice(start)).subarray(0, length).toString("utf8");
    messages.push(JSON.parse(body));
    rest = Buffer.from(rest.slice(start)).subarray(length).toString("utf8");
  }
  return { messages, rest };
}
