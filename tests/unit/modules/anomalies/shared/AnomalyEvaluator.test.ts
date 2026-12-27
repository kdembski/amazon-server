import { describe, expect, it } from "vitest";
import { AnomalyEvaluator } from "@/modules/anomalies/shared/AnomalyEvaluator";
import { buildListingPrice } from "../../../../support/factories";

const evaluator = new AnomalyEvaluator();

const newest = (reportable: boolean, active: boolean) => [
  buildListingPrice({ reportable, country: { active } }),
  buildListingPrice(),
];

describe("isReportable", () => {
  it("is reportable only when the newest price is reportable and its country active", () => {
    expect(evaluator.isReportable(newest(true, true))).toBe(true);
    expect(evaluator.isReportable(newest(true, false))).toBe(false);
    expect(evaluator.isReportable(newest(false, true))).toBe(false);
    expect(evaluator.isReportable(newest(false, false))).toBe(false);
  });

  it("ignores older prices", () => {
    const older = buildListingPrice({
      reportable: false,
      country: { active: false },
    });

    expect(evaluator.isReportable([buildListingPrice(), older])).toBe(true);
  });
});

// newest price first, as the marketplace passes them in
const history = (...values: number[]) =>
  values.map((value) => buildListingPrice({ value }));

describe("isBelowLowestOlder", () => {
  it("is true when the newest price is at most 50% of the lowest older one", () => {
    expect(evaluator.isBelowLowestOlder(history(40, 100, 80), 50)).toBe(true);
    expect(evaluator.isBelowLowestOlder(history(50, 100), 50)).toBe(true);
  });

  it("is false when the drop is smaller than 50%", () => {
    expect(evaluator.isBelowLowestOlder(history(51, 100), 50)).toBe(false);
    expect(evaluator.isBelowLowestOlder(history(41, 100, 80), 50)).toBe(false);
  });

  it("is false when a temporary spike is followed by a return to the earlier price", () => {
    expect(evaluator.isBelowLowestOlder(history(44.24, 111, 47.12), 50)).toBe(false);
    expect(evaluator.isBelowLowestOlder(history(23, 111, 47.12), 50)).toBe(true);
  });

  it("is blocked by any lower older price", () => {
    expect(evaluator.isBelowLowestOlder(history(40, 100, 100, 30, 100), 50)).toBe(false);
    expect(evaluator.isBelowLowestOlder(history(40, 40, 100, 100), 50)).toBe(false);
  });

  it("is false with a single price", () => {
    expect(evaluator.isBelowLowestOlder(history(40), 50)).toBe(false);
  });

  it("uses the given drop percent", () => {
    expect(evaluator.isBelowLowestOlder(history(70, 100), 30)).toBe(true);
    expect(evaluator.isBelowLowestOlder(history(71, 100), 30)).toBe(false);
  });
});
