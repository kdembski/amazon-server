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
const offer = (price: number, quantity: number, match = 5, quality = 5) => {
  return { name: "Bosch", price, quantity, match, quality, site: "Ceneo" };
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
    [50, 18, "KUPUJ", 27, 150],
    [44, 18, "MOŻE", 21.6, 120],
    [5, 1, "MOŻE", 3.5, 350],
    [50, 22, "MOŻE", 23, 104.5],
    [50, 26, "MOŻE", 19, 73.1],
    [100, 64, "NIE", 26, 40.6],
    [50, 30, "MOŻE", 15, 50],
    [100, 80, "NIE", 10, 12.5],
    [30, 18, "MOŻE", 9, 50],
    [1, 0.3, "NIE", 0.6, 200],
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
    const offers = [offer(30, 1), offer(60, 1, 4, 3), offer(500, 1, 0, 5), offer(900, 1, 5, 0)];

    // Weights 1, 0.8² × 0.6 = 0.384, 0, 0; median with the estimate 60 × 0.5 at half 0.942: 30; price factors 1 and
    // 0.5^(4 × (2 − 0.8)) = 0.0359; price (30 + 60 × 0.0138) / 1.0138 = 30.41, sale (30.41 × 1.0138 + 0.5 × 60) / 1.5138
    // = 40.2
    expect(calculator.getAnswer(analysis([50, 70], offers), 10, 10)).toEqual(
      expect.objectContaining({ price: 30.41, sale: 40.2 })
    );
  });

  it("lets a lone offer far dearer than the estimate barely move the sale", () => {
    // Weight 0.9² × 0.2 = 0.162; median 50; factor 0.25^(4 × (2 − 0.9)) = 0.00223; sale (300 × 0.000361 + 50 × 0.5) /
    // 0.500361 = 50.2
    expect(calculator.getAnswer(analysis([50], [offer(300, 1, 4.5, 1)]), 10, 10)).toEqual(
      expect.objectContaining({ price: 300, sale: 50.2 })
    );
  });

  it("raises a cheaper offer only as far as its match is sure", () => {
    // Weights 0.2² = 0.04 and 1; median 40; factors 2^(4 × 0.2) = 1.741 and 1; price (20 × 0.0696 + 40) / 1.0696 = 38.7
    expect(calculator.getAnswer(analysis([], [offer(20, 1, 1, 5), offer(40, 1)]), 10, 10)).toEqual(
      expect.objectContaining({ price: 38.7 })
    );
  });

  it("lowers a dearer offer the more the weaker its match", () => {
    // Weights 1 and 0.04; mean 21.6 / 1.04 = 20.77; factors 1.0385^4 = 1.163 and 0.519^(4 × (2 − 0.2)) = 0.0089;
    // price (20 × 1.163 + 40 × 0.000356) / 1.1634 = 20.01
    expect(calculator.getAnswer(analysis([], [offer(20, 1), offer(40, 1, 1, 5)]), 10, 10)).toEqual(
      expect.objectContaining({ price: 20.01 })
    );
  });

  it("compares the offers with the weighted median, so a dear outlier does not make the dearer offers count", () => {
    const offers = [
      offer(18, 24, 4, 1),
      offer(48.51, 60, 4, 1),
      offer(36.68, 36, 4, 1),
      offer(39.81, 24, 3, 1.5),
      offer(59.9, 24, 4.5, 1),
      offer(31.52, 6, 4, 1.5),
      offer(199.99, 12, 4.5, 2.5),
    ];

    // Scaled 18, 21.27, 25.46, 39.81, 59.9, 109.76, 373.2; with the estimate 18.5 × 0.5 the mean would be 103.2 and
    // the median at half 0.759 is 25.46, so 39.81 and dearer lose weight instead of gaining it
    expect(calculator.getAnswer(analysis([15, 22], offers, { quantity: 24 }), 10, 10)).toEqual(
      expect.objectContaining({ price: 20.88, sale: 19.9 })
    );
  });

  it("caps the price ratio at 2 for a cheaper offer, also one priced at 0, and at 4 for a dearer one", () => {
    // Median 0; factors 2^4 = 16 and 0.25^4 = 0.0039 at match 5; price 100 × 0.0039 / 16.0039 = 0.02
    expect(calculator.getAnswer(analysis([], [offer(0, 1), offer(100, 1)]), 10, 10)).toEqual(
      expect.objectContaining({ price: 0.02 })
    );
  });

  it("leaves the price empty and takes the estimate when every offer has a rating of 0", () => {
    expect(calculator.getAnswer(analysis([80], [offer(30, 1, 0, 5)]), 10, 10)).toEqual(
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

  it("lowers the weight of an offer of another quantity linearly with the quantity ratio, at most by half", () => {
    const offers = [offer(10, 1), offer(10, 2)];

    // 10 and 10 × 0.5^0.9 = 5.36 weighted 1 and 0.5 + 0.5 × 0.5 = 0.75; mean 8.01, price factors 0.801^4 and 1.495^4
    expect(calculator.getAnswer(analysis([], offers), 10, 10)).toEqual(
      expect.objectContaining({ price: 5.82, sale: 5.8 })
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
