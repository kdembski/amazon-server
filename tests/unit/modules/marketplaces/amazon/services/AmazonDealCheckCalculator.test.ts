import { describe, expect, it } from "vitest";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";

const output = (sale: number | null, cost: number | null) => ({
  query: "bosch",
  attributes: "",
  price: [],
  estimate: [],
  sale,
  cost,
  reasoning: "",
});

describe("AmazonDealCheckCalculator", () => {
  const calculator = new AmazonDealCheckCalculator();

  it.each([
    // profit = sale × 0.9 − 5 − cost
    [100, 30, "KUPUJ", 55, 183.3],
    [52, 19, "KUPUJ", 22.8, 120],
    [50, 20, "MOŻE", 20, 100],
    [50, 21, "MOŻE", 19, 90.5],
    [100, 60, "MOŻE", 25, 41.7],
    [50, 25, "MOŻE", 15, 60],
    [100, 70, "NIE", 15, 21.4],
    [30, 13, "NIE", 9, 69.2],
    [20, 30, "NIE", -17, -56.7],
    [null, 50, "MOŻE", null, null],
    [100, null, "MOŻE", null, null],
    [100, 0, "MOŻE", null, null],
  ])("rates sale %s and cost %s as %s with profit %s and ROI %s", (sale, cost, verdict, profit, roi) => {
    expect(calculator.getAnswer(output(sale, cost), 10, 5)).toEqual({
      ...output(sale, cost),
      verdict,
      profit,
      roi,
      commission: 10,
      shipping: 5,
    });
  });

  it("rounds the profit to 2 and the ROI to 1 decimal place", () => {
    const { profit, roi } = calculator.getAnswer(output(33.33, 7), 11, 0);

    expect(profit).toBe(22.66);
    expect(roi).toBe(323.8);
  });
});
