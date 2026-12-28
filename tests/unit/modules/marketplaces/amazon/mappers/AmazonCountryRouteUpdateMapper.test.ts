import { describe, expect, it } from "vitest";
import { AmazonCountryRouteUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonCountryRouteUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new AmazonCountryRouteUpdateMapper().toUpdateInput({
      priority: 1,
      proxyType: "datacenter",
      pdpSource: "twister",
      maxAttempts: 8,
    });

    expect(input).toStrictEqual({
      priority: 1,
      proxyType: "datacenter",
      pdpSource: "twister",
      maxAttempts: 8,
      updatedAt: FIXED_DATE,
    });
  });

  it("leaves out missing fields", () => {
    expect(new AmazonCountryRouteUpdateMapper().toUpdateInput({ priority: 1 })).toEqual({
      priority: 1,
      updatedAt: FIXED_DATE,
    });
  });
});
