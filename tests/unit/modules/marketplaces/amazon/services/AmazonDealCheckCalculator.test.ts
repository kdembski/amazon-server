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
const offer = (price: number, quantity: number, site = "Ceneo", marketplace?: string) => {
  return { name: "Bosch", price, quantity, site, marketplace };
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

  it("prices the offers per the product's quantity with Allegro weighing double and moves the estimate towards them", () => {
    const offers = [offer(100, 2), offer(30, 1, "Allegro", "allegro"), offer(40, 1, "Ceneo", "Allegro")];

    // (50 + 2 × 30 + 2 × 40) / 5 = 38; (3 × 38 + 60) / 4 = 43.5
    expect(calculator.getAnswer(analysis([50, 70], offers), 10, 10)).toEqual(
      expect.objectContaining({ price: 38, sale: 43.5 })
    );
  });

  it("converts the offer quantities to the product's quantity", () => {
    const offers = [offer(20, 500), offer(90, 2000)];

    // 20 × 1000 / 500 = 40, 90 × 1000 / 2000 = 45
    expect(calculator.getAnswer(analysis([], offers, { quantity: 1000 }), 10, 10)).toEqual(
      expect.objectContaining({ price: 42.5, sale: 42.5 })
    );
  });

  it("weighs an offer from the Allegro site in another shop as any other", () => {
    expect(calculator.getAnswer(analysis([], [offer(30, 1, "Allegro", "xkom"), offer(60, 1)]), 10, 10).price).toBe(45);
  });

  it("lowers the sale of a used product by 50%", () => {
    expect(calculator.getAnswer(analysis([100], [], { used: true }), 10, 10).sale).toBe(50);
  });

  it("rounds the price and sale to 2, the profit to 2 and the ROI to 1 decimal place", () => {
    const answer = calculator.getAnswer(analysis([], [offer(10, 3)]), 1, 11);
    const { profit, roi } = calculator.getAnswer(analysis([33.33]), 7, 11);

    expect(answer).toEqual(expect.objectContaining({ price: 3.33, sale: 3.33 }));
    expect(profit).toBe(22.66);
    expect(roi).toBe(323.8);
  });
});
