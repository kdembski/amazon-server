import { describe, expect, it } from "vitest";
import { AmazonAdValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdValidator";

const validator = new AmazonAdValidator();
const ad = { asin: "A", name: "n", image: "i", categoryName: "c" };

describe("AmazonAdValidator", () => {
  it("validateCreate returns a valid ad and rejects missing or too long fields", () => {
    expect(validator.validateCreate(ad)).toEqual(ad);
    for (const fields of [{ asin: undefined }, { name: "x".repeat(513) }, { image: "" }, { categoryName: 1 }]) {
      expect(() => validator.validateCreate({ ...ad, ...fields } as any)).toThrow(
        expect.objectContaining({ status: 400 })
      );
    }
  });

  it("isStorable accepts too long names, as the batch insert cuts them", () => {
    expect(validator.isStorable({ ...ad, name: "x".repeat(600) })).toBe(true);
  });

  it.each([[null], ["A"], [{ ...ad, asin: "" }], [{ ...ad, image: undefined }], [{ ...ad, categoryName: "x".repeat(64) }]])(
    "isStorable rejects %j",
    (value) => {
      expect(validator.isStorable(value)).toBe(false);
    }
  );
});
