import { describe, expect, it } from "vitest";
import { AmazonAdRecentPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdRecentPriceMapper";
import { AmazonAdPriceSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { buildPrice, buildPriceCountry } from "@tests/support/factories";

// A row of AmazonAdPriceRepository.getComparisonByAd; MySQL returns `active` as 0/1
const toRecentPriceRow = ({
  country: { tld, active, country },
  ...price
}: AmazonAdPriceSelectDto) => {
  return {
    ...price,
    tld,
    active: Number(active),
    shippedByAmazon: Number(price.shippedByAmazon),
    countryName: country.name,
    countryCode: country.code,
    currencyId: country.currencyId,
    currencyName: country.currency.name,
    currencyCode: country.currency.code,
    currencySymbol: country.currency.symbol,
    currencyCreatedAt: country.currency.createdAt,
    currencyUpdatedAt: country.currency.updatedAt,
  };
};

describe("AmazonAdRecentPriceMapper", () => {
  it("maps the joined rows to prices grouped by country in row order", () => {
    const pl = buildPriceCountry({ id: 1 });
    const de = buildPriceCountry({ id: 2, active: false });
    const pl1 = buildPrice({ country: pl });
    const de1 = buildPrice({ country: de, shippedByAmazon: false });
    const pl2 = buildPrice({ country: pl });

    const groups = new AmazonAdRecentPriceMapper().toCountryGroups(
      [pl1, de1, pl2].map(toRecentPriceRow)
    );

    expect(groups).toEqual([[pl1, pl2], [de1]]);
    expect(groups[0][0]).not.toHaveProperty("updatedAt");
  });

  it("returns no groups without rows", () => {
    expect(new AmazonAdRecentPriceMapper().toCountryGroups([])).toEqual([]);
  });
});
