import { describe, expect, it } from "vitest";
import { SystemLogCreateMapper } from "@/shared/logging/mappers/SystemLogCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("SystemLogCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new SystemLogCreateMapper().toCreateInput({
      level: "error",
      source: "x".repeat(70),
      message: "boom",
      context: { asin: "B0X" },
    });

    expect(input).toStrictEqual({
      level: "error",
      source: "x".repeat(63),
      message: "boom",
      context: { asin: "B0X" },
      createdAt: FIXED_DATE,
    });
  });

  it("maps a log without context", () => {
    const input = new SystemLogCreateMapper().toCreateInput({
      level: "info",
      source: "http",
      message: "POST /x",
    });

    expect(input).toStrictEqual({
      level: "info",
      source: "http",
      message: "POST /x",
      context: undefined,
      createdAt: FIXED_DATE,
    });
  });
});
