import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult, safeInt } from "./_util.ts";

const Schema = Type.Object(
  {
    hostname: Type.Optional(
      Type.String({ description: "Optional device hostname or id to scope the syslog." }),
    ),
    limit: Type.Optional(
      Type.Integer({ minimum: 1, maximum: 500, description: "Max number of log entries. Default 25." }),
    ),
  },
  { additionalProperties: false },
);

export function createLibrenmsSyslogTool(getClient: ClientFactory) {
  return {
    name: "librenms_syslog",
    label: "librenms: syslog",
    description:
      "Recent device syslog entries via GET /api/v0/logs/syslog (optionally scoped to a hostname or device id).",
    parameters: Schema,
    execute: async (_id: string, raw: Record<string, unknown>) => {
      const args = (raw ?? {}) as { hostname?: string; limit?: number };
      const limit = safeInt(args.limit ?? 25, "limit", { max: 500 });
      const path =
        args.hostname !== undefined
          ? `/logs/syslog/${encodeURIComponent(args.hostname)}?limit=${encodeURIComponent(limit)}`
          : `/logs/syslog?limit=${encodeURIComponent(limit)}`;
      const client = getClient();
      const r = await client.get<{
        status: string;
        logs: Array<Record<string, unknown>>;
      }>(path);
      return jsonToolResult({
        count: r.logs?.length ?? 0,
        logs: r.logs ?? [],
      });
    },
  };
}
