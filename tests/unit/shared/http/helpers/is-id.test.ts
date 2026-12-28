import { describe, expect, it } from "vitest";
import { isId } from "@/shared/http/helpers/is-id";

describe("isId", () => {
  it("accepts positive integers of an INT column only", () => {
    expect([1, 2147483647].every(isId)).toBe(true);
    expect([0, -1, 1.5, 2147483648, NaN, "1", null, undefined].some(isId)).toBe(false);
  });
});
