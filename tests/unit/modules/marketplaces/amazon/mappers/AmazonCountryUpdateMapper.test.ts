import { describe, expect, it } from "vitest";
import { AmazonCountryUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonCountryUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new AmazonCountryUpdateMapper().toUpdateInput({
      tld: "com.be",
      scraped: false,
      active: false,
    });

    expect(input).toStrictEqual({
      tld: "com.be",
      scraped: false,
      active: false,
      updatedAt: FIXED_DATE,
    });
  });
});
