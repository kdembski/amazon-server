import { describe, expect, it } from "vitest";
import { BusinessLogCreateMapper } from "@/modules/monitoring/mappers/BusinessLogCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("BusinessLogCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new BusinessLogCreateMapper().toCreateInput({
      type: "ad_scraped",
      marketplace: "amazon",
      data: { asin: "B0X" },
    });

    expect(input).toStrictEqual({
      type: "ad_scraped",
      marketplace: "amazon",
      data: { asin: "B0X" },
      createdAt: FIXED_DATE,
    });
  });
});
