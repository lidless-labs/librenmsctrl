import { Type } from "@sinclair/typebox";
import type { ClientFactory } from "./_util.ts";
import { jsonToolResult, safeInt } from "./_util.ts";

const Schema = Type.Object(
  { id: Type.Integer({ minimum: 1, description: "Alert rule id." }) },
  { additionalProperties: false },
);

export function createLibrenmsGetAlertRuleTool(getClient: ClientFactory) {
  return {
    name: "librenms_get_alert_rule",
    label: "librenms: get alert rule",
    description: "Fetch an alert rule by id via GET /api/v0/rules/{id}.",
    parameters: Schema,
    execute: async (_toolCallId: string, raw: Record<string, unknown>) => {
      const id = safeInt(raw.id, "id");
      const r = await getClient().get<{ rules?: Array<Record<string, unknown>> }>(
        `/rules/${encodeURIComponent(id)}`,
      );
      return jsonToolResult({ rule: r.rules?.[0] ?? null });
    },
  };
}
