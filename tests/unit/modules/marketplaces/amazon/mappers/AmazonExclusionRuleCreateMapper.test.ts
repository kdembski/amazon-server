import { describe, expect, it } from "vitest";
import { AmazonExclusionRuleCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonExclusionRuleCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new AmazonExclusionRuleCreateMapper().toCreateInput({ value: " sony " });

    expect(input).toStrictEqual({
      value: "sony",
      categoryId: null,
      inverted: false,
      createdAt: FIXED_DATE,
    });
  });

  it("keeps an inverted rule", () => {
    const input = new AmazonExclusionRuleCreateMapper().toCreateInput({
      value: "sony",
      categoryId: 2,
      inverted: true,
    });

    expect(input).toStrictEqual({
      value: "sony",
      categoryId: 2,
      inverted: true,
      createdAt: FIXED_DATE,
    });
  });

  it("rejects an invalid rule with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({ value: "a++b" })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("rejects a non-integer categoryId with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({ value: "sony", categoryId: "12" as any })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("rejects an inverted rule without a category with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({ value: "sony", inverted: true })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});
