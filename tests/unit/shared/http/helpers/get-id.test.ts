import { describe, expect, it } from "vitest";
import { getId } from "@/shared/http/helpers/get-id";

describe("getId", () => {
  it("returns the id as a number", () => {
    expect(getId("5")).toBe(5);
    expect(getId("2147483647")).toBe(2147483647);
  });

  it.each([["5abc"], ["abc"], ["0"], ["-1"], ["1.5"], [""], ["2147483648"]])("rejects %j", (value) => {
    expect(() => getId(value)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
