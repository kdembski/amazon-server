import { describe, expect, it } from "vitest";
import { AmazonExclusionRuleBatchMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleBatchMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonExclusionRuleBatchMapper", () => {
  it("maps creates, updates and deletes", () => {
    expect(
      new AmazonExclusionRuleBatchMapper().toBatchInput({
        create: [{ value: " sony ", categoryId: 2 }],
        update: [{ id: 3, categoryId: null }],
        delete: [4],
      })
    ).toEqual({
      create: [{ value: "sony", categoryId: 2, inverted: false, createdAt: FIXED_DATE }],
      update: [
        { id: 3, data: { value: undefined, categoryId: null, inverted: undefined } },
      ],
      delete: [4],
    });
  });

  it("treats missing lists as empty", () => {
    expect(new AmazonExclusionRuleBatchMapper().toBatchInput({})).toEqual({
      create: [],
      update: [],
      delete: [],
    });
  });

  it.each([
    ["a non-object body", null],
    ["a non-array list", { delete: 4 }],
    ["an invalid id", { delete: [0] }],
    ["an update without id", { update: [{ value: "sony" }] }],
    ["an invalid rule", { create: [{ value: "a +" }] }],
  ])("rejects %s with status 400", (_, dto) => {
    expect(() =>
      new AmazonExclusionRuleBatchMapper().toBatchInput(dto as any)
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});
