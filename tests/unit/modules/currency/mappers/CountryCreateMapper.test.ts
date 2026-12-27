import { describe, expect, it } from "vitest";
import { CountryCreateMapper } from "@/modules/currency/mappers/CountryCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CountryCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new CountryCreateMapper().toCreateInput({
      name: "Germany",
      code: "de",
      currencyId: 2,
    });

    expect(input).toStrictEqual({
      name: "Germany",
      code: "de",
      currency: { connect: { id: 2 } },
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
