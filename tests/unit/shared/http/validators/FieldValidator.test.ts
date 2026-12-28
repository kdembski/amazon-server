import { describe, expect, it } from "vitest";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const validator = new FieldValidator();
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("FieldValidator", () => {
  it("returns valid values", () => {
    expect(validator.validateString("abc", "Name", 3)).toBe("abc");
    expect(validator.validateId(3, "Id")).toBe(3);
    expect(validator.validateBoolean(false, "Active")).toBe(false);
  });

  it.each([[""], [" "], ["abcd"], [5], [null], [undefined]])("rejects the string %j", (value) => {
    rejects(() => validator.validateString(value, "Name", 3));
  });

  it.each([[0], ["3"], [undefined]])("rejects the id %j", (value) => {
    rejects(() => validator.validateId(value, "Id"));
  });

  it.each([["true"], [1], [undefined]])("rejects the boolean %j", (value) => {
    rejects(() => validator.validateBoolean(value, "Active"));
  });
});
