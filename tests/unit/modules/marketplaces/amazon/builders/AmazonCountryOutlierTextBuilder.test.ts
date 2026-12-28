import { describe, expect, it } from "vitest";
import { AmazonCountryOutlierTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonCountryOutlierTextBuilder";
import { buildListingPrice } from "@tests/support/factories";

const country = (code: string) => ({ name: code, code, currencyCode: "PLN" });

describe("AmazonCountryOutlierTextBuilder", () => {
  it("lists the countries in one text, the cheapest bold with its link and drop", () => {
    const builder = new AmazonCountryOutlierTextBuilder();
    const prices = [
      buildListingPrice({ value: 5.2, url: "https://www.amazon.pl/dp/B0X", country: country("pl") }),
      buildListingPrice({ value: 27.874, country: country("be") }),
      buildListingPrice({ value: 32.44, country: country("tr") }),
    ];

    expect(builder.getCountries(prices, -14)).toEqual([
      [
        "<:flag_pl:1584841943030960230> \u2009[**5.20 PLN**](https://www.amazon.pl/dp/B0X) (-14%)",
        "<:flag_be:1584841958680166410> \u200927.87 PLN",
        "🇹🇷 \u200932.44 PLN",
      ].join("\n"),
    ]);
  });

  it("leaves out a missing or zero drop", () => {
    const builder = new AmazonCountryOutlierTextBuilder();
    const prices = [buildListingPrice({ value: 10, url: "u", country: country("pl") })];

    expect(builder.getCountries(prices)).toEqual(["<:flag_pl:1584841943030960230> \u2009[**10.00 PLN**](u)"]);
    expect(builder.getCountries(prices, 0)).toEqual(builder.getCountries(prices));
  });
});
