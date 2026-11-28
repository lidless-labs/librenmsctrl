import { describe, it, expect, afterEach } from "vitest";
import { startFakeLibreNms, type FakeLibreNms } from "../fake-librenms.ts";
import { LibreNmsClient } from "../../src/librenms-client.ts";
import { createLibrenmsEventLogTool } from "../../src/tools/librenms_event_log.ts";
import { validateToolArgs, ValidationError } from "../../src/validate.ts";

let fake: FakeLibreNms | null = null;
afterEach(async () => {
  if (fake) await fake.close();
  fake = null;
});

function makeTool() {
  return createLibrenmsEventLogTool(
    () =>
      new LibreNmsClient({
        url: fake!.baseUrl,
        token: "t",
        tlsInsecure: false,
      }),
  );
}

describe("librenms_event_log", () => {
  it("rejects limits above the schema maximum", () => {
    expect(() => validateToolArgs(createLibrenmsEventLogTool(() => { throw new Error("unexpected client"); }).parameters, "librenms_event_log", { limit: 501 }))
      .toThrow(ValidationError);
  });
  it("GETs /logs/eventlog with default limit when no device_id", async () => {
    fake = await startFakeLibreNms([
      {
        method: "GET",
        path: "/api/v0/logs/eventlog?limit=25",
        status: 200,
        body: {
          status: "ok",
          logs: [
            { event_id: 1, type: "interface", message: "ifOperStatus changed" },
            { event_id: 2, type: "system", message: "device rebooted" },
          ],
        },
      },
    ]);
    const tool = makeTool();
    const r = await tool.execute("test", {});
    const payload = JSON.parse(r.content[0].text);
    expect(payload.count).toBe(2);
    expect(payload.logs).toHaveLength(2);
    expect(fake.requests[0].path).toBe("/api/v0/logs/eventlog?limit=25");
  });

  it("GETs /logs/eventlog/{device_id} with custom limit when filtered", async () => {
    fake = await startFakeLibreNms([
      {
        method: "GET",
        path: "/api/v0/logs/eventlog/7?limit=10",
        status: 200,
        body: {
          status: "ok",
          logs: [
            { event_id: 99, device_id: 7, message: "port flap" },
          ],
        },
      },
    ]);
    const tool = makeTool();
    const r = await tool.execute("test", { device_id: 7, limit: 10 });
    const payload = JSON.parse(r.content[0].text);
    expect(payload.count).toBe(1);
    expect(fake.requests[0].path).toBe("/api/v0/logs/eventlog/7?limit=10");
  });

  it("encodes the time window, page and sort options with the upstream parameter names", async () => {
    fake = await startFakeLibreNms([{
      method: "GET",
      path: "/api/v0/logs/eventlog?limit=25&start=2&from=2026-05-17+02%3A00%3A00&to=2026-05-17+03%3A00%3A00&sortorder=DESC",
      status: 200,
      body: { status: "ok", total: 61, logs: [{ event_id: 1 }] },
    }]);
    const r = await makeTool().execute("test", {
      start: 2, from: "2026-05-17 02:00:00", to: "2026-05-17 03:00:00", sortorder: "DESC",
    });
    const payload = JSON.parse(r.content[0].text);
    expect(fake.requests[0].path).toBe("/api/v0/logs/eventlog?limit=25&start=2&from=2026-05-17+02%3A00%3A00&to=2026-05-17+03%3A00%3A00&sortorder=DESC");
    expect(payload).toMatchObject({ count: 1, total: 61 });
  });

  it("rejects metacharacters in from before making a request", async () => {
    fake = await startFakeLibreNms([]);
    await expect(makeTool().execute("test", { from: "2026-05-17 02:00:00&limit=999" })).rejects.toThrow(/from must be/);
    expect(fake.requests).toHaveLength(0);
  });

  it("rejects mixed and reversed boundaries before making a request", async () => {
    fake = await startFakeLibreNms([]);
    await expect(makeTool().execute("test", { from: "2026-05-17 03:00:00", to: "123" })).rejects.toThrow(/both be dates or both be integer ids/);
    await expect(makeTool().execute("test", { from: "2026-05-17 04:00:00", to: "2026-05-17 03:00:00" })).rejects.toThrow(/from must not be after to/);
    expect(fake.requests).toHaveLength(0);
  });
});
