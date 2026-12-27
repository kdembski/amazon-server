import { describe, expect, it } from "vitest";
import { AmazonAdMissingCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdMissingCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonAdMissingCreateMapper", () => {
  it("maps the ids to a row of a create many input", () => {
    const input = new AmazonAdMissingCreateMapper().toCreateManyInput(3, 4);

    expect(input).toStrictEqual({ adId: 3, routeId: 4, createdAt: FIXED_DATE });
  });
});
