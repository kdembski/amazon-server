import { describe, expect, it, vi } from "vitest";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";

const output = (estimate: number[]) => ({ queries: ["bosch"], quantity: 1, estimate, reasoning: "" });
const analysis = (estimate: number[], offers: object[] = [], { quantity = 1, used = false } = {}) => {
  return {
    output: { ...output(estimate), quantity },
    offers,
    usage: {},
    sources: { details: used ? { used } : null, offers: [] },
  } as never;
};
const offer = (price: number, quantity: number, match = 5, credibility = 5) => {
  return { name: "Bosch", price, quantity, match, credibility, site: "Ceneo" };
};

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
    // Without offers the sale is the estimate; profit = sale × 0.9 − cost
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
    const estimate = sale === null ? [] : [sale];

    expect(calculator.getAnswer(analysis(estimate), cost, 10)).toEqual({
      ...output(estimate),
      price: null,
      sale,
      verdict,
      cost,
      profit,
      roi,
      commission: 10,
    });
  });

  it("weights the offers by their ratings and moves the estimate towards them by the offers' weight", () => {
    const offers = [offer(30, 1), offer(60, 1, 4, 3), offer(500, 1, 1, 5), offer(900, 1, 5, 1)];

    // Weights 1, 0.75² × 0.5 = 0.28125, 0, 0; mean 36.59; price factors (36.59 / 30)^4 = 2.2117,
    // (36.59 / 60)^(4 × 0.75 × 0.5) = 0.4762; price (30 × 2.2117 + 60 × 0.1339) / 2.3456 = 31.71,
    // sale (31.71 × 1.28125 + 0.5 × 60) / 1.78125 = 39.7
    expect(calculator.getAnswer(analysis([50, 70], offers), 10, 10)).toEqual(
      expect.objectContaining({ price: 31.71, sale: 39.7 })
    );
  });

  it("caps the price ratio at 2 both ways, also for an offer priced at 0", () => {
    // Mean 50; factors 2^4 = 16 and 0.5^4 = 0.0625; price 100 × 0.0625 / 16.0625 = 0.39
    expect(calculator.getAnswer(analysis([], [offer(0, 1), offer(100, 1)]), 10, 10)).toEqual(
      expect.objectContaining({ price: 0.39 })
    );
  });

  it("leaves the price empty and takes the estimate when every offer has a rating of 1", () => {
    expect(calculator.getAnswer(analysis([80], [offer(30, 1, 1, 5)]), 10, 10)).toEqual(
      expect.objectContaining({ price: null, sale: 80 })
    );
  });

  it("scales the offer prices to the product's quantity with each further piece worth less", () => {
    const offers = [offer(20, 500), offer(90, 2000)];

    // 20 × 2^0.9 = 37.32, 90 × 0.5^0.9 = 48.23; mean 42.78, price factors 1.146^4 and 0.887^4
    expect(calculator.getAnswer(analysis([], offers, { quantity: 1000 }), 10, 10)).toEqual(
      expect.objectContaining({ price: 40.2, sale: 40.2 })
    );
  });

  it("rates a product estimated at 0 as NIE", () => {
    expect(calculator.getAnswer(analysis([0]), 10, 10)).toEqual(
      expect.objectContaining({ sale: 0, verdict: "NIE", profit: -10, roi: -100 })
    );
  });

  it("lowers the sale of a used product by 50%", () => {
    expect(calculator.getAnswer(analysis([100], [], { used: true }), 10, 10).sale).toBe(50);
  });

  it("rounds the price to 2, the sale to 1, the profit to 2 and the ROI to 1 decimal place", () => {
    const answer = calculator.getAnswer(analysis([], [offer(10, 3)]), 1, 11);
    const { profit, roi } = calculator.getAnswer(analysis([33.3]), 7, 11);

    expect(answer).toEqual(expect.objectContaining({ price: 3.72, sale: 3.7 }));
    expect(profit).toBe(22.64);
    expect(roi).toBe(323.4);
  });
});
