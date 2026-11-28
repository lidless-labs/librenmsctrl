import { afterEach, describe, expect, it } from "vitest";
import { startFakeLibreNms, type FakeLibreNms } from "../fake-librenms.ts";
import { LibreNmsClient } from "../../src/librenms-client.ts";
import { createLibrenmsAuthlogTool } from "../../src/tools/librenms_authlog.ts";
import { createLibrenmsSyslogTool } from "../../src/tools/librenms_syslog.ts";

let fake: FakeLibreNms | null = null;
afterEach(async () => {
  if (fake) await fake.close();
  fake = null;
});

function makeClient() {
  return () => new LibreNmsClient({ url: fake!.baseUrl, token: "t", tlsInsecure: false });
}

describe("librenms_syslog", () => {
  it("reads the unscoped endpoint with the default limit", async () => {
    fake = await startFakeLibreNms([
      { method: "GET", path: "/api/v0/logs/syslog?limit=25", status: 200, body: { status: "ok", logs: [{ message: "link changed" }] } },
    ]);
    const result = await createLibrenmsSyslogTool(makeClient()).execute("test", {});
    expect(JSON.parse(result.content[0].text)).toEqual({ count: 1, logs: [{ message: "link changed" }] });
    expect(fake.requests[0].path).toBe("/api/v0/logs/syslog?limit=25");
  });

  it("scopes by hostname, percent-encodes it, and accepts the maximum limit", async () => {
    const hostname = "sw1/../x?limit=999";
    const encoded = encodeURIComponent(hostname);
    fake = await startFakeLibreNms([
      { method: "GET", path: `/api/v0/logs/syslog/${encoded}?limit=500`, status: 200, body: { status: "ok", logs: [] } },
    ]);
    const result = await createLibrenmsSyslogTool(makeClient()).execute("test", { hostname, limit: 500 });
    expect(JSON.parse(result.content[0].text)).toEqual({ count: 0, logs: [] });
    expect(fake.requests[0].path).toBe(`/api/v0/logs/syslog/${encoded}?limit=500`);
  });

  it("rejects limits outside 1 through 500", async () => {
    fake = await startFakeLibreNms();
    const tool = createLibrenmsSyslogTool(makeClient());
    await expect(tool.execute("test", { limit: 0 })).rejects.toThrow("limit must be >= 1");
    await expect(tool.execute("test", { limit: 501 })).rejects.toThrow("limit must be <= 500");
    expect(fake.requests).toHaveLength(0);
  });
});

describe("librenms_authlog", () => {
  it("reads authlog with a custom limit and returns an empty result", async () => {
    fake = await startFakeLibreNms([
      { method: "GET", path: "/api/v0/logs/authlog?limit=500", status: 200, body: { status: "ok", logs: [] } },
    ]);
    const result = await createLibrenmsAuthlogTool(makeClient()).execute("test", { limit: 500 });
    expect(JSON.parse(result.content[0].text)).toEqual({ count: 0, logs: [] });
    expect(fake.requests[0].path).toBe("/api/v0/logs/authlog?limit=500");
  });

  it("enforces the same limit bounds", async () => {
    fake = await startFakeLibreNms();
    const tool = createLibrenmsAuthlogTool(makeClient());
    await expect(tool.execute("test", { limit: 0 })).rejects.toThrow("limit must be >= 1");
    await expect(tool.execute("test", { limit: 501 })).rejects.toThrow("limit must be <= 500");
    expect(fake.requests).toHaveLength(0);
  });
});
