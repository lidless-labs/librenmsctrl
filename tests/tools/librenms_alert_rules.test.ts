import { afterEach, describe, expect, it, vi } from "vitest";
import { LibreNmsClient } from "../../src/librenms-client.ts";
import { createLibrenmsGetAlertRuleTool } from "../../src/tools/librenms_get_alert_rule.ts";
import { createLibrenmsListAlertRulesTool } from "../../src/tools/librenms_list_alert_rules.ts";
import { startFakeLibreNms, type FakeLibreNms } from "../fake-librenms.ts";

let fake: FakeLibreNms | null = null;
afterEach(async () => {
  if (fake) await fake.close();
  fake = null;
});
const makeClient = () => new LibreNmsClient({ url: fake!.baseUrl, token: "t", tlsInsecure: false });

describe("alert rule tools", () => {
  it("lists rules with the API count", async () => {
    fake = await startFakeLibreNms([{ method: "GET", path: "/api/v0/rules", status: 200, body: { status: "ok", count: 1, rules: [{ id: "1", rule: "devices.status != 0" }] } }]);
    const result = await createLibrenmsListAlertRulesTool(makeClient).execute("test", {});
    expect(JSON.parse(result.content[0]!.text)).toEqual({ count: 1, rules: [{ id: "1", rule: "devices.status != 0" }] });
    expect(fake.requests.map(({ method, path }) => ({ method, path }))).toEqual([{ method: "GET", path: "/api/v0/rules" }]);
  });

  it("gets the first rule from the API response", async () => {
    fake = await startFakeLibreNms([{ method: "GET", path: "/api/v0/rules/7", status: 200, body: { status: "ok", count: 1, rules: [{ id: "7", severity: "critical", disabled: 1 }] } }]);
    const result = await createLibrenmsGetAlertRuleTool(makeClient).execute("test", { id: 7 });
    expect(JSON.parse(result.content[0]!.text)).toEqual({ rule: { id: "7", severity: "critical", disabled: 1 } });
  });

  it("returns null when the API response has no rule", async () => {
    fake = await startFakeLibreNms([{ method: "GET", path: "/api/v0/rules/7", status: 200, body: { status: "ok", count: 0, rules: [] } }]);
    const result = await createLibrenmsGetAlertRuleTool(makeClient).execute("test", { id: 7 });
    expect(JSON.parse(result.content[0]!.text)).toEqual({ rule: null });
  });

  it("surfaces a clear client error for an unknown rule", async () => {
    fake = await startFakeLibreNms([{ method: "GET", path: "/api/v0/rules/404", status: 404, body: { status: "error", message: "Alert rule not found" } }]);
    await expect(createLibrenmsGetAlertRuleTool(makeClient).execute("test", { id: 404 })).rejects.toThrow("LibreNMS 404: Alert rule not found");
  });

  it("rejects invalid ids before creating a client or making a request", async () => {
    fake = await startFakeLibreNms();
    const getClient = vi.fn(makeClient);
    const tool = createLibrenmsGetAlertRuleTool(getClient);
    await expect(tool.execute("test", { id: 0 })).rejects.toThrow(/id must be >= 1/);
    await expect(tool.execute("test", { id: 1.5 })).rejects.toThrow(/id must be an integer/);
    expect(getClient).not.toHaveBeenCalled();
    expect(fake.requests).toHaveLength(0);
  });
});
