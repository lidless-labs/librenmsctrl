import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult, safeInt, safeLogWindow } from "./_util.ts";

const Schema = Type.Object(
  {
    device_id: Type.Optional(
      Type.Integer({
        minimum: 1,
        description: "Optional device id to scope the event log.",
      }),
    ),
    limit: Type.Optional(
      Type.Integer({
        minimum: 1,
        maximum: 500,
        description: "Max number of log entries. Default 25.",
      }),
    ),
    start: Type.Optional(Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER, description: "Rows to skip from the start of the result set." })),
    from: Type.Optional(Type.String({ description: "Start date/time in the LibreNMS server timezone, or a positive event id." })),
    to: Type.Optional(Type.String({ description: "End date/time in the LibreNMS server timezone, or a positive event id." })),
    sortorder: Type.Optional(Type.Union([Type.Literal("ASC"), Type.Literal("DESC")])),
  },
  { additionalProperties: false },
);

export function createLibrenmsEventLogTool(getClient: ClientFactory) {
  return {
    name: "librenms_event_log",
    label: "librenms: event log",
    description:
      "Recent device events via GET /api/v0/logs/eventlog (optionally scoped to a device_id). Covers device up/down, syslog ingestion, etc. Distinct from alertlog.",
    parameters: Schema,
    execute: async (_id: string, raw: Record<string, unknown>) => {
      const args = (raw ?? {}) as { device_id?: number; limit?: number; start?: number; from?: string; to?: string; sortorder?: "ASC" | "DESC" };
      const window = safeLogWindow(args.from, args.to);
      const params = new URLSearchParams();
      params.set("limit", String(safeInt(args.limit ?? 25, "limit", { max: 500 })));
      if (args.start !== undefined) params.set("start", String(safeInt(args.start, "start", { min: 0, max: Number.MAX_SAFE_INTEGER })));
      if (window.from) params.set("from", window.from.value);
      if (window.to) params.set("to", window.to.value);
      if (args.sortorder !== undefined) params.set("sortorder", args.sortorder);
      const base = args.device_id !== undefined
        ? `/logs/eventlog/${encodeURIComponent(safeInt(args.device_id, "device_id"))}`
        : "/logs/eventlog";
      const path = `${base}?${params.toString()}`;
      const client = getClient();
      const r = await client.get<{
        status: string;
        logs: Array<Record<string, unknown>>;
        total?: number;
      }>(path);
      return jsonToolResult({
        count: r.logs?.length ?? 0,
        total: r.total,
        logs: r.logs ?? [],
      });
    },
  };
}
