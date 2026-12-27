import { describe, expect, it } from "vitest";
import { AmazonCountryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonCountryCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new AmazonCountryCreateMapper().toCreateInput({
      countryId: 2,
      tld: "com.be",
      scraped: true,
      active: true,
    });

    expect(input).toStrictEqual({
      countryId: 2,
      tld: "com.be",
      scraped: true,
      active: true,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
