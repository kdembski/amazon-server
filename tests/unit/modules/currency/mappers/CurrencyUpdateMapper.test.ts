import { describe, expect, it } from "vitest";
import { CurrencyUpdateMapper } from "@/modules/currency/mappers/CurrencyUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CurrencyUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new CurrencyUpdateMapper().toUpdateInput({
      name: "Euro",
      code: "EUR",
      symbol: "€",
    });

    expect(input).toStrictEqual({ name: "Euro", code: "EUR", symbol: "€", updatedAt: FIXED_DATE });
  });
});
