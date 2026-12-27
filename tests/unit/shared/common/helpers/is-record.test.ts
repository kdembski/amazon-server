import { describe, expect, it } from "vitest";
import { isRecord } from "@/shared/common/helpers/is-record";

describe("isRecord", () => {
  it("accepts only objects that are not arrays", () => {
    expect([{}, { a: 1 }].map(isRecord)).toEqual([true, true]);
    expect([null, undefined, [], "a", 1].map(isRecord)).toEqual([false, false, false, false, false]);
  });
});
