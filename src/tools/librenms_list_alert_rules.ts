import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult } from "./_util.ts";

const Schema = Type.Object({}, { additionalProperties: false });

export function createLibrenmsListAlertRulesTool(getClient: ClientFactory) {
  return {
    name: "librenms_list_alert_rules",
    label: "librenms: list alert rules",
    description: "List alert rules via GET /api/v0/rules.",
    parameters: Schema,
    execute: async (_toolCallId: string, _raw: Record<string, unknown>) => {
      const r = await getClient().get<{
        count?: number;
        rules?: Array<Record<string, unknown>>;
      }>("/rules");
      return jsonToolResult({ count: r.count ?? r.rules?.length ?? 0, rules: r.rules ?? [] });
    },
  };
}
