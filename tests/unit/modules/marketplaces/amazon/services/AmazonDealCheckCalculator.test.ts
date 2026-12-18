import { describe, expect, it, vi } from "vitest";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";

const output = (sale: number | null) => ({
  listingQuery: "bosch",
  attributes: "",
  marketQuery: { query: "bosch", requiredWords: ["bosch"], excludedWords: [] },
  price: [],
  estimate: [],
  sale,
  reasoning: "",
});

describe("AmazonDealCheckCalculator", () => {
  const getPlnRates = vi.fn().mockResolvedValue([{ source: { code: "EUR" }, value: 4.25 }]);
  const calculator = new AmazonDealCheckCalculator({ getPlnRates } as never);

  it.each([
    [
      "the cheapest price in PLN",
      [
        { value: 59.99, currency: "EUR" },
        { value: 299, currency: "PLN" },
      ],
      254.96,
    ],
    [
      "a PLN price cheaper than the foreign ones",
      [
        { value: 199, currency: "PLN" },
        { value: 59.99, currency: "EUR" },
      ],
      199,
    ],
    [
      "the priced ones only",
      [
        { value: 10, currency: "SEK" },
        { value: 299, currency: "PLN" },
      ],
      299,
    ],
    ["null without a rate", [{ value: 700, currency: "SEK" }], null],
  ])("getCost returns %s", async (_, prices, cost) => {
    await expect(calculator.getCost(prices)).resolves.toBe(cost);
  });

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
    expect(calculator.getAnswer(output(sale), cost, 10)).toEqual({
      ...output(sale),
      verdict,
      cost,
      profit,
      roi,
      commission: 10,
    });
  });

  it("rounds the profit to 2 and the ROI to 1 decimal place", () => {
    const { profit, roi } = calculator.getAnswer(output(33.33), 7, 11);

    expect(profit).toBe(22.66);
    expect(roi).toBe(323.8);
  });
});
