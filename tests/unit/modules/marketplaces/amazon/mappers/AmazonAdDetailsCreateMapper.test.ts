import { describe, expect, it } from "vitest";
import { AmazonAdDetailsCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdDetailsCreateMapper";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

const mapper = new AmazonAdDetailsCreateMapper();
const details = {
  brand: "Bosch",
  model: "GSR 12V",
  quantity: 2,
  used: false,
  color: "blue",
  size: "M",
  weight: "1 kg",
  capacity: "2 l",
  gtin: "4059952514550",
  other: "Voltage: 12 V",
};

describe("AmazonAdDetailsCreateMapper", () => {
  it("maps the known fields and leaves out the others", () => {
    const output = { ...details, extra: "x" } as AmazonDetailsOutput;

    expect(mapper.toCreateInput(7, output)).toEqual({
      adId: 7,
      ...details,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it("maps a missing or empty text to null", () => {
    const output = { ...details, brand: "", model: undefined } as unknown as AmazonDetailsOutput;

    expect(mapper.toCreateInput(7, output)).toMatchObject({ brand: null, model: null });
  });

  it.each([
    ["brand", 255],
    ["model", 512],
    ["color", 512],
    ["size", 255],
    ["weight", 255],
    ["capacity", 255],
    ["gtin", 255],
    ["other", 16_000],
  ] as const)("cuts %s to %i characters", (field, length) => {
    const input = mapper.toCreateInput(7, { ...details, [field]: "a".repeat(length + 1) });

    expect(input[field]).toBe("a".repeat(length));
  });

  it.each([
    ["a combining accent", "a".repeat(254) + "o\u0301", "a".repeat(254) + "o"],
    ["emoji", "😀".repeat(256), "😀".repeat(255)],
  ])("counts code points, like MySQL, when it cuts a text with %s", (_name, size, expected) => {
    expect(mapper.toCreateInput(7, { ...details, size }).size).toBe(expected);
  });

  it.each([1.5, -1, 2_147_483_648, null, undefined])("maps the quantity %s to null", (quantity) => {
    expect(mapper.toCreateInput(7, { ...details, quantity } as AmazonDetailsOutput).quantity).toBeNull();
  });
});
