import { describe, expect, it } from "vitest";
import { CountryUpdateMapper } from "@/modules/currency/mappers/CountryUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("CountryUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new CountryUpdateMapper().toUpdateInput({
      name: "Germany",
      code: "de",
      currencyId: 2,
    });

    expect(input).toStrictEqual({
      name: "Germany",
      code: "de",
      currency: { connect: { id: 2 } },
      updatedAt: FIXED_DATE,
    });
  });
});
