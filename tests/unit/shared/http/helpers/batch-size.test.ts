import { describe, expect, it } from "vitest";
import { getBatchSize } from "@/shared/http/helpers/batch-size";

describe("getBatchSize", () => {
  it.each([
    ["20", 20],
    ["5000", 5000],
    ["5001", 5000],
    [undefined, 50],
  ])("maps %j to %i", (value, expected) => {
    expect(getBatchSize(value)).toBe(expected);
  });

  it.each([["0"], ["-5"], ["7abc"], ["abc"], [""], ["1.5"], [["1", "2"]]])("rejects %j", (value) => {
    expect(() => getBatchSize(value)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
