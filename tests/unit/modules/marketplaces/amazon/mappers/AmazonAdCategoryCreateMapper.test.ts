import { describe, expect, it } from "vitest";
import { AmazonAdCategoryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonAdCategoryCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new AmazonAdCategoryCreateMapper().toCreateInput({ name: "tools" });

    expect(input).toStrictEqual({ name: "tools", createdAt: FIXED_DATE, updatedAt: FIXED_DATE });
  });
});
