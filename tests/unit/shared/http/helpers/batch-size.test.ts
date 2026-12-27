import { describe, expect, it } from "vitest";
import { getBatchSize } from "@/shared/http/helpers/batch-size";

describe("getBatchSize", () => {
  it("parses the given size", () => {
    expect(getBatchSize("20")).toBe(20);
  });

  it("falls back to 50 for a missing, invalid or zero size", () => {
    expect(getBatchSize(undefined as unknown as string)).toBe(50);
    expect(getBatchSize("abc")).toBe(50);
    expect(getBatchSize("0")).toBe(50);
  });
});
