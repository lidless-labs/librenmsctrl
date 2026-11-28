import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult, safeInt } from "./_util.ts";

const Schema = Type.Object(
  {
    hostname: Type.Optional(
      Type.Transform(
        Type.String({
          minLength: 1,
          pattern: "\\S",
          description: "Optional device hostname or numeric device id as a string to scope the syslog.",
        }),
      )
        .Decode((hostname) => hostname.trim())
        .Encode((hostname) => hostname),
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
      "Recent device syslog entries via GET /api/v0/logs/syslog (optionally scoped to a hostname or numeric device id as a string).",
    parameters: Schema,
    execute: async (_id: string, raw: Record<string, unknown>) => {
      const args = (raw ?? {}) as { hostname?: string; limit?: number };
      const limit = safeInt(args.limit ?? 25, "limit", { max: 500 });
      const hostname = args.hostname?.trim();
      if (args.hostname !== undefined && !hostname) {
        throw new Error("hostname must not be empty");
      }
      const path =
        hostname !== undefined
          ? `/logs/syslog/${encodeURIComponent(hostname)}?limit=${encodeURIComponent(limit)}&sortorder=DESC`
          : `/logs/syslog?limit=${encodeURIComponent(limit)}&sortorder=DESC`;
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
