import { describe, expect, it } from "vitest";
import { safeLogBoundary, safeLogWindow } from "../../src/tools/_util.ts";

describe("safeLogBoundary", () => {
  it("parses valid date/time and positive integer boundaries", () => {
    expect(safeLogBoundary("2026-05-17 02:00:00", "from")).toEqual({ kind: "date", value: "2026-05-17 02:00:00" });
    expect(safeLogBoundary("123", "to")).toEqual({ kind: "id", value: "123" });
  });

  it.each(["0", "-1", "1.5", "9007199254740992", "2026-02-30 00:00:00", "2026-05-17 02:00:00&limit=1"]) (
    "rejects invalid boundary %s",
    (value) => expect(() => safeLogBoundary(value, "from")).toThrow(),
  );

  it("checks bounds are the same kind and ordered", () => {
    expect(() => safeLogWindow("123", "2026-05-17 03:00:00")).toThrow(/both be dates or both be integer ids/);
    expect(() => safeLogWindow("456", "123")).toThrow(/from must not be after to/);
    expect(safeLogWindow("123", "456")).toEqual({
      from: { kind: "id", value: "123" },
      to: { kind: "id", value: "456" },
    });
  });
});
