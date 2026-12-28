import { describe, expect, it, vi } from "vitest";
import { validateOptional } from "@/shared/http/helpers/validate-optional";

describe("validateOptional", () => {
  it("validates every value except undefined", () => {
    const validate = vi.fn((value: unknown) => `valid ${value}`);

    expect(validateOptional(undefined, validate)).toBeUndefined();
    expect(validate).not.toHaveBeenCalled();
    expect(validateOptional(null, validate)).toBe("valid null");
  });
});
