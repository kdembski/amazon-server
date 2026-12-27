import { describe, expect, it } from "vitest";
import { AmazonCountryRouteCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonCountryRouteCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new AmazonCountryRouteCreateMapper().toCreateInput({
      countryId: 2,
      priority: 3,
      proxyType: "direct",
      pdpSource: "aod",
      maxAttempts: 6,
    });

    expect(input).toStrictEqual({
      countryId: 2,
      priority: 3,
      proxyType: "direct",
      pdpSource: "aod",
      maxAttempts: 6,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
