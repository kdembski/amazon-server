import { describe, expect, it } from "vitest";
import { CurrencyExchangeRateUpdateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CurrencyExchangeRateUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new CurrencyExchangeRateUpdateMapper().toUpdateInput({ value: 4.3 });

    expect(input).toStrictEqual({ value: 4.3, updatedAt: FIXED_DATE });
  });
});
