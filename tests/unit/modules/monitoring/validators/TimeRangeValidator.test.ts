import { describe, expect, it } from "vitest";
import { TimeRangeValidator } from "@/modules/monitoring/validators/TimeRangeValidator";

const validator = new TimeRangeValidator();

const DAY = 86_400_000;

describe("TimeRangeValidator", () => {
  it("accepts a range of exactly 30 days", () => {
    expect(
      validator.validate({ from: "2026-10-01T00:00:00Z", to: "2026-10-31T00:00:00Z" })
    ).toEqual({
      from: new Date("2026-10-01T00:00:00Z"),
      to: new Date("2026-10-31T00:00:00Z"),
    });
  });

  it.each([
    ["missing from", { to: "2026-10-02T00:00:00Z" }],
    ["missing to", { from: "2026-10-01T00:00:00Z" }],
    ["an invalid date", { from: "abc", to: "2026-10-02T00:00:00Z" }],
    ["from equal to to", { from: "2026-10-01T00:00:00Z", to: "2026-10-01T00:00:00Z" }],
    ["from after to", { from: "2026-10-02T00:00:00Z", to: "2026-10-01T00:00:00Z" }],
    [
      "more than 30 days",
      { from: "2026-10-01T00:00:00Z", to: new Date(Date.parse("2026-10-01T00:00:00Z") + 30 * DAY + 1).toISOString() },
    ],
    ["an array value", { from: ["2026-10-01T00:00:00Z", "x"], to: "2026-10-02T00:00:00Z" }],
    ["no query", undefined],
  ])("rejects %s with a 400 error", (_, query) => {
    expect(() => validator.validate(query)).toThrow(
      expect.objectContaining({
        status: 400,
        message: "from and to must be ISO dates with from < to and at most 30 days apart",
      })
    );
  });
});
