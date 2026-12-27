import { describe, expect, it } from "vitest";
import { floorHour, getPreviousRange, toHourIso } from "@/modules/monitoring/helpers/hours";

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

describe("floorHour", () => {
  it("drops minutes, seconds and milliseconds", () => {
    expect(floorHour(new Date("2026-10-18T10:59:59.990Z"))).toEqual(new Date("2026-10-18T10:00:00Z"));
  });
});
