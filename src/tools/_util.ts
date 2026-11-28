import { boundResult } from "@lidless-labs/effect-operator-kit";
import type { LibreNmsClient } from "../librenms-client.ts";

export type ClientFactory = () => LibreNmsClient;

// A type alias, not an interface, so it stays assignable to the MCP SDK's open result type.
export type ToolResultShape = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

/**
 * Apply the kit's UTF-8 byte cap to a hand-built result. An oversize result is cut
 * with the kit's `[truncated: ...]` marker and gains `structuredContent:
 * { truncated: true, ... }`; `isError` is kept.
 */
export function boundToolResult<T extends ToolResultShape>(result: T): T {
  return boundResult<ToolResultShape>(result) as T;
}

function escapeJsonMarkers(text: string): string {
  // Escape keys and values without changing the decoded JSON data or envelope.
  return text.replace(/[<>&\u2028\u2029]/gu, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * Success tool result. Keeps the historical content-only shape (2-space JSON, no
 * `details`, no `isError`, no `structuredContent`) that LibreNMS golden contracts
 * require, under the kit's byte cap.
 */
export function jsonToolResult(payload: unknown): ToolResultShape {
  return boundToolResult({
    content: [{ type: "text" as const, text: escapeJsonMarkers(JSON.stringify(payload, null, 2) ?? "null") }],
  });
}

/**
 * Error tool result matching repo contracts used by MCP boundaries / golden-write.
 */
export function toolFail(message: string) {
  return boundToolResult({
    content: [
      {
        type: "text" as const,
        text: escapeJsonMarkers(JSON.stringify({ error: message })),
      },
    ],
    isError: true as const,
  });
}

/**
 * Write-gate refusal as an MCP error envelope.
 */
export function toolRefuseUnconfirmed(toolName: string) {
  const message = `${toolName} is a write operation. Pass {"confirm": true} to proceed.`;
  return {
    content: [
      {
        type: "text" as const,
        text: escapeJsonMarkers(JSON.stringify({ error: message })),
      },
    ],
    isError: true as const,
  };
}

/**
 * Defense-in-depth coercion for numeric id/limit params that get interpolated
 * into URL paths or query strings. Runtime schema validation already enforces
 * these, but coercing here guarantees only a safe positive integer (optionally
 * bounded) ever reaches a request, even if a caller bypasses the dispatcher.
 */
export function safeInt(
  value: unknown,
  label: string,
  opts: { min?: number; max?: number } = {},
): number {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : NaN;
  if (!Number.isInteger(n)) {
    throw new Error(`${label} must be an integer, got: ${String(value)}`);
  }
  const min = opts.min ?? 1;
  if (n < min) throw new Error(`${label} must be >= ${min}, got: ${n}`);
  if (opts.max !== undefined && n > opts.max) {
    throw new Error(`${label} must be <= ${opts.max}, got: ${n}`);
  }
  return n;
}

export type LogBoundary = { kind: "date"; value: string } | { kind: "id"; value: string };

/** Parse a LibreNMS log boundary once and reject values unsafe for a query. */
export function safeLogBoundary(value: unknown, label: string): LogBoundary {
  if (typeof value !== "string") throw new Error(`${label} must be a date/time or positive integer id`);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    const parsed = new Date(`${value.replace(" ", "T")}Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 19).replace("T", " ") === value) {
      return { kind: "date", value };
    }
  }
  if (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))) return { kind: "id", value };
  throw new Error(`${label} must be YYYY-MM-DD HH:MM:SS or a positive integer id`);
}

/** Validate a pair using the parsed kind and ordered values. */
export function safeLogWindow(from?: unknown, to?: unknown): { from?: LogBoundary; to?: LogBoundary } {
  const parsedFrom = from === undefined ? undefined : safeLogBoundary(from, "from");
  const parsedTo = to === undefined ? undefined : safeLogBoundary(to, "to");
  if (parsedFrom && parsedTo) {
    if (parsedFrom.kind !== parsedTo.kind) throw new Error("from and to must both be dates or both be integer ids");
    const reversed = parsedFrom.kind === "id"
      ? Number(parsedFrom.value) > Number(parsedTo.value)
      : parsedFrom.value > parsedTo.value;
    if (reversed) throw new Error("from must not be after to");
  }
  return { from: parsedFrom, to: parsedTo };
}
