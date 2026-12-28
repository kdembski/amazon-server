import { describe, expect, it } from "vitest";
import { AmazonAdCategoryValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdCategoryValidator";

const validator = new AmazonAdCategoryValidator();
const dto = { name: "audio" };
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("AmazonAdCategoryValidator", () => {
  it("returns the known fields of a create", () => {
    expect(validator.validateCreate({ ...dto, id: 5 } as typeof dto)).toEqual(dto);
  });

  it.each([[{ name: "" }], [{ name: "x".repeat(64) }]])("rejects a create with %j", (fields) => {
    rejects(() => validator.validateCreate({ ...dto, ...fields } as any));
  });

  it("returns only the sent fields of an update", () => {
    expect(validator.validateUpdate({ active: true })).toEqual({ active: true });
  });

  it.each([[{ name: null }], [{ active: 1 }]])("rejects an update with %j", (fields) => {
    rejects(() => validator.validateUpdate(fields as any));
  });
});
