import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult, safeInt } from "./_util.ts";

const Schema = Type.Object(
  {
    limit: Type.Optional(
      Type.Integer({ minimum: 1, maximum: 500, description: "Max number of log entries. Default 25." }),
    ),
  },
  { additionalProperties: false },
);

export function createLibrenmsAuthlogTool(getClient: ClientFactory) {
  return {
    name: "librenms_authlog",
    label: "librenms: auth log",
    description: "Recent LibreNMS authentication log entries via GET /api/v0/logs/authlog.",
    parameters: Schema,
    execute: async (_id: string, raw: Record<string, unknown>) => {
      const args = (raw ?? {}) as { limit?: number };
      const limit = safeInt(args.limit ?? 25, "limit", { max: 500 });
      const client = getClient();
      const r = await client.get<{
        status: string;
        logs: Array<Record<string, unknown>>;
      }>(`/logs/authlog?limit=${encodeURIComponent(limit)}&sortorder=DESC`);
      return jsonToolResult({
        count: r.logs?.length ?? 0,
        logs: r.logs ?? [],
      });
    },
  };
}
