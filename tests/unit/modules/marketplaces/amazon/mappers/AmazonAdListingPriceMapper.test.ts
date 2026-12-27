import { describe, expect, it } from "vitest";
import { AmazonAdListingPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdListingPriceMapper";
import { buildCurrency, buildPrice, buildPriceCountry } from "@tests/support/factories";

describe("AmazonAdListingPriceMapper", () => {
  const mapper = new AmazonAdListingPriceMapper();

  it("marks only shippedByAmazon prices of scraped countries as reportable", () => {
    const pl = buildPriceCountry({ id: 1 });
    const de = buildPriceCountry({ id: 2 });
    const se = buildPriceCountry({ id: 3 });
    const countryPrices = mapper.toListingPrices(
      "B0X",
      [
        [
          buildPrice({ country: pl, shippedByAmazon: true }),
          buildPrice({ country: pl, shippedByAmazon: false }),
        ],
        [buildPrice({ country: de, shippedByAmazon: false })],
        [buildPrice({ country: se, shippedByAmazon: true })],
      ],
      [1, 2]
    );

    expect(
      countryPrices.map((prices) => prices.map((price) => price.reportable))
    ).toEqual([[true, false], [false], [false]]);
    expect(
      countryPrices.map((prices) => prices.map((price) => price.scraped))
    ).toEqual([[true, true], [true], [false]]);
  });

  it("copies value, createdAt, country id and fields and currency code and builds the url from the tld", () => {
    const eur = buildCurrency({ code: "EUR" });
    const price = buildPrice({
      value: 12.5,
      createdAt: new Date("2026-02-03T04:05:06.000Z"),
      country: buildPriceCountry({
        name: "Germany",
        code: "de",
        tld: "de",
        active: false,
        currencyId: eur.id,
        currency: eur,
      }),
    });

    const countryPrices = mapper.toListingPrices("B0X", [[price]], [price.countryId]);

    expect(countryPrices).toStrictEqual([
      [
        {
          value: price.value,
          createdAt: new Date("2026-02-03T04:05:06.000Z"),
          scraped: true,
          reportable: true,
          url: "https://www.amazon.de/dp/B0X",
          country: {
            id: price.country.country.id,
            name: "Germany",
            code: "de",
            active: false,
            currencyId: eur.id,
            currencyCode: "EUR",
          },
        },
      ],
    ]);
  });
});
