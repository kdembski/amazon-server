import { describe, expect, it } from "vitest";
import { AmazonExclusionRuleUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleUpdateMapper";

describe("AmazonExclusionRuleUpdateMapper", () => {
  it("clears the category", () => {
    const input = new AmazonExclusionRuleUpdateMapper().toUpdateInput({ categoryId: null });

    expect(input).toStrictEqual({ value: undefined, categoryId: null, inverted: undefined });
  });

  it("keeps the category", () => {
    const input = new AmazonExclusionRuleUpdateMapper().toUpdateInput({ value: "bose" });

    expect(input).toStrictEqual({ value: "bose", categoryId: undefined, inverted: undefined });
  });

  it("inverts the rule", () => {
    const input = new AmazonExclusionRuleUpdateMapper().toUpdateInput({
      categoryId: 2,
      inverted: true,
    });

    expect(input).toStrictEqual({ value: undefined, categoryId: 2, inverted: true });
  });

  it("rejects an invalid rule with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ value: "a++b" })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("rejects a non-integer categoryId with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ categoryId: 1.5 })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("rejects an inverted rule without a category with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ inverted: true })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});
