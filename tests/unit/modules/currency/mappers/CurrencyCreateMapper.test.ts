import { describe, expect, it } from "vitest";
import { CurrencyCreateMapper } from "@/modules/currency/mappers/CurrencyCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CurrencyCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new CurrencyCreateMapper().toCreateInput({
      name: "Euro",
      code: "EUR",
      symbol: "€",
    });

    expect(input).toStrictEqual({
      name: "Euro",
      code: "EUR",
      symbol: "€",
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
