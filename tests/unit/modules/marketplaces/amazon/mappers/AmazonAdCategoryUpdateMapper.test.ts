import { describe, expect, it } from "vitest";
import { AmazonAdCategoryUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonAdCategoryUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new AmazonAdCategoryUpdateMapper().toUpdateInput({ name: "tools" });

    expect(input).toStrictEqual({ name: "tools", updatedAt: FIXED_DATE });
  });
});
