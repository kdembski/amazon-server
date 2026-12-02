import { describe, expect, it } from "vitest";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";

const output = (sale: number | null, cost: number | null) => ({
  query: "bosch",
  attributes: "",
  queries: ["bosch"],
  similarQuery: "",
  price: [],
  estimate: [],
  similar: [],
  sale,
  cost,
  reasoning: "",
});

describe("AmazonDealCheckCalculator", () => {
  const calculator = new AmazonDealCheckCalculator();

  it.each([
    // profit = sale × 0.9 − cost
    [100, 30, "KUPUJ", 60, 200],
    [44, 18, "KUPUJ", 21.6, 120],
    [50, 22, "MOŻE", 23, 104.5],
    [50, 26, "MOŻE", 19, 73.1],
    [100, 64, "MOŻE", 26, 40.6],
    [50, 30, "MOŻE", 15, 50],
    [100, 80, "NIE", 10, 12.5],
    [30, 18, "NIE", 9, 50],
    [20, 30, "NIE", -12, -40],
    [null, 50, "MOŻE", null, null],
    [100, null, "MOŻE", null, null],
    [100, 0, "MOŻE", null, null],
  ])("rates sale %s and cost %s as %s with profit %s and ROI %s", (sale, cost, verdict, profit, roi) => {
    expect(calculator.getAnswer(output(sale, cost), 10)).toEqual({
      ...output(sale, cost),
      verdict,
      profit,
      roi,
      commission: 10,
    });
  });

  it("rounds the profit to 2 and the ROI to 1 decimal place", () => {
    const { profit, roi } = calculator.getAnswer(output(33.33, 7), 11);

    expect(profit).toBe(22.66);
    expect(roi).toBe(323.8);
  });
});
