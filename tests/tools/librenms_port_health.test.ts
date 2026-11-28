import { describe, it, expect, afterEach } from "vitest";
import { startFakeLibreNms, type FakeLibreNms } from "../fake-librenms.ts";
import { LibreNmsClient } from "../../src/librenms-client.ts";
import { createLibrenmsPortHealthTool } from "../../src/tools/librenms_port_health.ts";

let fake: FakeLibreNms | null = null;
afterEach(async () => {
  if (fake) await fake.close();
  fake = null;
});

const PATH =
  "/api/v0/ports?columns=device_id,ifName,ifInErrors_rate,ifOutErrors_rate,ifSpeed,ifInOctets_rate,ifOutOctets_rate";

async function execute(ports: Array<Record<string, unknown>>, args = {}) {
  fake = await startFakeLibreNms([
    { method: "GET", path: PATH, status: 200, body: { status: "ok", ports } },
  ]);
  const tool = createLibrenmsPortHealthTool(
    () => new LibreNmsClient({ url: fake!.baseUrl, token: "t", tlsInsecure: false }),
  );
  expect(tool.name).toBe("librenms_port_health");
  const result = await tool.execute("test-id", args);
  expect(fake.requests.map(({ method, path }) => ({ method, path }))).toEqual([
    { method: "GET", path: PATH },
  ]);
  return JSON.parse(result.content[0].text);
}

function names(payload: { top: Array<{ ifName: string }> }) {
  return payload.top.map((p) => p.ifName);
}

describe("librenms_port_health", () => {
  it("ranks current inbound errors above huge lifetime counts by default", async () => {
    const ports = [
      { device_id: 1, ifName: "historic", ifInErrors: 999999999, ifInErrors_rate: 0 },
      { device_id: 1, ifName: "active", ifInErrors: 5, ifInErrors_rate: "2.5" },
      { device_id: 1, ifName: "moderate", ifInErrors: 50, ifInErrors_rate: 1 },
    ];
    const payload = await execute(ports);
    expect(payload.metric).toBe("errors_in");
    expect(payload.limit).toBe(10);
    expect(names(payload)).toEqual(["active", "moderate", "historic"]);
    expect(payload.top[0].ifInErrors_rate).toBe("2.5");
  });

  it("slices to the default limit after sorting", async () => {
    const payload = await execute(Array.from({ length: 12 }, (_, i) => ({
      ifName: `port-${i}`, ifInErrors_rate: i,
    })));
    expect(payload.top).toHaveLength(10);
    expect(names(payload)).toEqual(Array.from({ length: 10 }, (_, i) => `port-${11 - i}`));
  });

  it("honors limit and ranks current outbound errors above lifetime counts", async () => {
    const payload = await execute([
      { ifName: "historic", ifOutErrors: 999999999, ifOutErrors_rate: 0 },
      { ifName: "active", ifOutErrors: 9, ifOutErrors_rate: "9" },
      { ifName: "moderate", ifOutErrors: 7, ifOutErrors_rate: 7 },
    ], { limit: 2, metric: "errors_out" });
    expect(payload.metric).toBe("errors_out");
    expect(payload.limit).toBe(2);
    expect(names(payload)).toEqual(["active", "moderate"]);
    expect(payload.top[0].ifOutErrors_rate).toBe("9");
  });

  it.each([
    ["errors_in", "ifInErrors_rate"],
    ["errors_out", "ifOutErrors_rate"],
  ])("sorts missing and invalid %s rates after valid zero", async (metric, field) => {
    const invalid = [undefined, null, "", "  ", "bad", "NaN", "Infinity", -1, "-2", false, [], {}];
    const payload = await execute([
      ...invalid.map((value, i) => ({ ifName: `invalid-${i}`, [field]: value })),
      { ifName: "zero", [field]: 0 },
      // Speed is irrelevant when ranking errors.
      { ifName: "active", [field]: "0.5", ifSpeed: 0 },
    ], { metric, limit: 30 });
    expect(names(payload)).toEqual(["active", "zero", ...invalid.map((_, i) => `invalid-${i}`)]);
    expect(payload.top.every((p: { utilization_percent: unknown }) => p.utilization_percent === null)).toBe(true);
  });

  it("converts combined octets per second to percent and retains raw rates", async () => {
    const half = {
      ifName: "half", ifSpeed: "1000000000", ifInOctets_rate: "31250000",
      ifOutOctets_rate: "31250000", ifInErrors_rate: "0.25", ifOutErrors_rate: 2,
    };
    const payload = await execute([
      // Lifetime octets must not affect utilization.
      { ifName: "idle", ifSpeed: 1000000000, ifInOctets: 999999999999, ifOutOctets: 999999999999,
        ifInOctets_rate: 0, ifOutOctets_rate: 0 },
      half,
      { ifName: "quarter", ifSpeed: 1000000000, ifInOctets_rate: 31250000, ifOutOctets_rate: 0 },
      { ifName: "full-duplex", ifSpeed: 1000000000, ifInOctets_rate: 93750000, ifOutOctets_rate: 93750000 },
    ], { metric: "utilization" });
    expect(names(payload)).toEqual(["full-duplex", "half", "quarter", "idle"]);
    expect(payload.top.map((p: { utilization_percent: number }) => p.utilization_percent)).toEqual([150, 50, 25, 0]);
    expect(payload.top[1]).toEqual({ ...half, utilization_percent: 50 });
  });

  it.each([
    { ifSpeed: 0 }, { ifSpeed: "0" }, { ifSpeed: undefined }, { ifSpeed: null },
    { ifSpeed: -1 }, { ifSpeed: "bad" }, { ifSpeed: "Infinity" },
    { ifInOctets_rate: undefined }, { ifOutOctets_rate: undefined },
    { ifInOctets_rate: null }, { ifOutOctets_rate: "" }, { ifInOctets_rate: "  " },
    { ifInOctets_rate: -1 }, { ifOutOctets_rate: "NaN" }, { ifInOctets_rate: "Infinity" },
    { ifInOctets_rate: false }, { ifOutOctets_rate: [] }, { ifInOctets_rate: {} },
    { ifInOctets_rate: Number.MAX_VALUE, ifOutOctets_rate: Number.MAX_VALUE },
    { ifSpeed: Number.MIN_VALUE },
  ])("sorts unavailable utilization last without a non-finite result: %j", async (invalid) => {
    const payload = await execute([
      { ifName: "invalid", ifSpeed: 1000000000, ifInOctets_rate: 31250000, ifOutOctets_rate: 31250000, ...invalid },
      { ifName: "idle", ifSpeed: 1000000000, ifInOctets_rate: 0, ifOutOctets_rate: 0 },
      { ifName: "half", ifSpeed: 1000000000, ifInOctets_rate: 62500000, ifOutOctets_rate: 0 },
    ], { metric: "utilization" });
    expect(names(payload)).toEqual(["half", "idle", "invalid"]);
    expect(payload.top.map((p: { utilization_percent: number | null }) => p.utilization_percent)).toEqual([50, 0, null]);
  });

  it("handles an empty port list", async () => {
    const payload = await execute([]);
    expect(payload.top).toEqual([]);
  });
});
