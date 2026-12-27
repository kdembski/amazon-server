import { describe, expect, it } from "vitest";
import { AmazonDealCheckOutputValidator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckOutputValidator";

const validator = new AmazonDealCheckOutputValidator();
const valuation = (overrides: object = {}) => ({
  offers: [{ offer: 1, quantity: 2, match: 80, quality: 100 }],
  quantity: 1,
  unit: "szt.",
  estimate: [320],
  reasoning: "Oferty zgodne z szacunkiem.",
  ...overrides,
});

describe("AmazonDealCheckOutputValidator", () => {
  it("accepts a product output with string queries only", () => {
    expect(validator.isProductOutput({ queries: ["a", "b"] })).toBe(true);
    expect(validator.isProductOutput({ queries: ["a", 1] })).toBe(false);
    expect(validator.isProductOutput(null)).toBe(false);
  });

  it("accepts a filter output with integer offer numbers only", () => {
    expect(validator.isFilterOutput({ offers: [1, 3] })).toBe(true);
    expect(validator.isFilterOutput({ offers: [1.5] })).toBe(false);
    expect(validator.isFilterOutput(undefined)).toBe(false);
  });

  it("accepts a complete valuation output", () => {
    expect(validator.isValuationOutput(valuation())).toBe(true);
  });

  it.each([
    ["a missing offer list", { offers: undefined }],
    ["an offer without a number", { offers: [{ quantity: 1, match: 1, quality: 1 }] }],
    ["an offer quantity of zero", { offers: [{ offer: 1, quantity: 0, match: 1, quality: 1 }] }],
    ["a rating over 100", { offers: [{ offer: 1, quantity: 1, match: 101, quality: 1 }] }],
    ["a fractional rating", { offers: [{ offer: 1, quantity: 1, match: 1, quality: 1.5 }] }],
    ["a negative quantity", { quantity: -1 }],
    ["an unknown unit", { unit: "kg" }],
    ["a non-number estimate", { estimate: ["320"] }],
    ["a missing reasoning", { reasoning: undefined }],
    ["a placeholder reasoning", { reasoning: " Brak. " }],
  ])("rejects a valuation output with %s", (_, overrides) => {
    expect(validator.isValuationOutput(valuation(overrides))).toBe(false);
  });

  it("rejects an empty valuation output", () => {
    expect(validator.isValuationOutput(null)).toBe(false);
  });
});
