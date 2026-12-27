import { describe, expect, it } from "vitest";
import { floorHour, getPreviousRange, toHourIso, toHourPoints } from "@/modules/monitoring/helpers/hours";

describe("getPreviousRange", () => {
  it("is the same length right before the range", () => {
    expect(getPreviousRange({ from: new Date(10_000), to: new Date(13_600) })).toEqual({
      from: new Date(6_400),
      to: new Date(10_000),
    });
  });
});

describe("toHourIso", () => {
  it("turns epoch seconds into an ISO string", () => {
    expect(toHourIso(1792350000)).toBe("2026-10-18T19:00:00.000Z");
  });
});

describe("toHourPoints", () => {
  it("turns hourly rows into points sorted by hour", () => {
    expect(toHourPoints([{ hour: 7200, value: 2 }, { hour: 3600, value: 1 }])).toEqual([
      { t: "1970-01-01T01:00:00.000Z", value: 1 },
      { t: "1970-01-01T02:00:00.000Z", value: 2 },
    ]);
  });
});

describe("floorHour", () => {
  it("drops minutes, seconds and milliseconds", () => {
    expect(floorHour(new Date("2026-10-18T10:59:59.990Z"))).toEqual(new Date("2026-10-18T10:00:00Z"));
  });
});
