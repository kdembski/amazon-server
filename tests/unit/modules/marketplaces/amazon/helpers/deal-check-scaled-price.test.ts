import { describe, expect, it } from "vitest";
import { getScaledPrice } from "@/modules/marketplaces/amazon/helpers/deal-check-scaled-price";

describe("deal-check-scaled-price", () => {
  it("scales the price to the product's quantity with each further piece worth less", () => {
    expect(getScaledPrice(20, 500, 1000)).toBeCloseTo(37.32, 2);
    expect(getScaledPrice(90, 2000, 1000)).toBeCloseTo(48.23, 2);
  });

  it("keeps the price of an offer of the product's quantity", () => {
    expect(getScaledPrice(35, 300, 300)).toBe(35);
  });
});
