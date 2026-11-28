import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult } from "./_util.ts";
import { PORT_HEALTH_COLUMNS, rankPortHealth } from "../port-health.ts";

const Schema = Type.Object(
  {
    limit: Type.Optional(
      Type.Integer({
        minimum: 1,
        description: "Number of top ports to return. Default 10.",
      }),
    ),
    metric: Type.Optional(
      Type.Union(
        [
          Type.Literal("errors_in"),
          Type.Literal("errors_out"),
          Type.Literal("utilization"),
        ],
        { description: "Ranking metric. Default 'errors_in'." },
      ),
    ),
  },
  { additionalProperties: false },
);

export function createLibrenmsPortHealthTool(getClient: ClientFactory) {
  return {
    name: "librenms_port_health",
    label: "librenms: port health",
    description:
      "Rank ports by errors_in (default) or errors_out per second, or combined utilization percent: (ifInOctets_rate + ifOutOctets_rate) * 8 / ifSpeed * 100. Missing or invalid metric inputs sort last. Uses GET /api/v0/ports with client-side sort.",
    parameters: Schema,
    execute: async (_id: string, raw: Record<string, unknown>) => {
      const args = (raw ?? {}) as {
        limit?: number;
        metric?: "errors_in" | "errors_out" | "utilization";
      };
      const limit = args.limit ?? 10;
      const metric = args.metric ?? "errors_in";
      const client = getClient();
      const r = await client.get<{
        status: string;
        ports: Array<Record<string, unknown>>;
      }>(`/ports?columns=${PORT_HEALTH_COLUMNS}`);
      return jsonToolResult({ metric, limit, top: rankPortHealth(r.ports ?? [], metric, limit) });
    },
  };
}
