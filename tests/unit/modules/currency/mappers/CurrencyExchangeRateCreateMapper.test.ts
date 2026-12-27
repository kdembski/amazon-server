import { describe, expect, it } from "vitest";
import { CurrencyExchangeRateCreateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CurrencyExchangeRateCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new CurrencyExchangeRateCreateMapper().toCreateInput({
      value: 4.3,
      sourceId: 1,
      targetId: 2,
    });

    expect(input).toStrictEqual({
      value: 4.3,
      source: { connect: { id: 1 } },
      target: { connect: { id: 2 } },
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
