import { describe, expect, it, vi } from "vitest";
import { AmazonAdPriceCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdPriceCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonAdPriceCreateMapper", () => {
  it("truncates createdAt to the 10 ms the TIMESTAMP(2) column stores", () => {
    vi.setSystemTime(new Date("2026-03-04T05:06:07.129Z"));
    const mapper = new AmazonAdPriceCreateMapper();
    const dto = { value: 5, adId: 1, countryId: 2 };
    const expected = new Date("2026-03-04T05:06:07.120Z");

    expect(mapper.toCreateManyInput(dto).createdAt).toEqual(expected);
  });

  describe("shippedByAmazon", () => {
    const cases: [object, boolean][] = [
      [{ shippedByAmazon: true }, true],
      [{ shippedByAmazon: false }, false],
      [{}, false],
      [{ shippedByAmazon: "true" }, false],
      [{ shippedByAmazon: 1 }, false],
    ];

    it.each(cases)("toCreateManyInput maps %o to %s", (extra, expected) => {
      const input = new AmazonAdPriceCreateMapper().toCreateManyInput({
        value: 5,
        adId: 1,
        countryId: 2,
        ...extra,
      } as any);

      expect(input).toStrictEqual({
        value: 5,
        adId: 1,
        countryId: 2,
        shippedByAmazon: expected,
        createdAt: FIXED_DATE,
        lastSeenAt: FIXED_DATE,
      });
    });
  });
});
