import { describe, expect, it } from "vitest";
import { maskToken } from "@/modules/settings/helpers/mask-token";

describe("maskToken", () => {
  it("keeps the last 4 characters", () => {
    expect(maskToken("123/abcdef")).toBe("…cdef");
  });
});
