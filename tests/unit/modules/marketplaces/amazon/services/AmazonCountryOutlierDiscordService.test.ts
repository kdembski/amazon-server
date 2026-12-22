import { describe, expect, it } from "vitest";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { AmazonCountryOutlierDiscordService } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierDiscordService";
import { buildAd, buildListingPrice } from "../../../../../support/factories";
import { fakeDiscordChannelService } from "../../../../../support/fakes";

const country = (code: string) => ({ name: code, code, currencyCode: "PLN" });

describe("AmazonCountryOutlierDiscordService", () => {
  it("lists the countries in one text, the cheapest bold with its link and drop", () => {
    const service = new AmazonCountryOutlierDiscordService(fakeDiscordChannelService().service);
    const prices = [
      buildListingPrice({ value: 5.2, url: "https://www.amazon.pl/dp/B0X", country: country("pl") }),
      buildListingPrice({ value: 27.874, country: country("be") }),
      buildListingPrice({ value: 32.44, country: country("tr") }),
    ];

    expect(service.getCountries(prices, -14)).toEqual([
      [
        "[<:flag_pl:1584841943030960230> \u2009**5.20 zł**](https://www.amazon.pl/dp/B0X) (-14%)",
        "<:flag_be:1584841958680166410> \u200927.87 zł",
        "🇹🇷 \u200932.44 zł",
      ].join("\n"),
    ]);
  });

  it("leaves out a missing or zero drop", () => {
    const service = new AmazonCountryOutlierDiscordService(fakeDiscordChannelService().service);
    const prices = [buildListingPrice({ value: 10, url: "u", country: country("pl") })];

    expect(service.getCountries(prices)).toEqual(["[<:flag_pl:1584841943030960230> \u2009**10.00 zł**](u)"]);
    expect(service.getCountries(prices, 0)).toEqual(service.getCountries(prices));
  });

  it("sends the message of the ad with the country texts", async () => {
    const discord = fakeDiscordChannelService();
    const service = new AmazonCountryOutlierDiscordService(discord.service);
    const ad = buildAd({ asin: "B0X" });
    const prices = [buildListingPrice({ value: 10 }), buildListingPrice({ value: 50 })];

    await service.send(3, ad, prices, -20);

    const message = new AmazonAdMessageBuilder().build(ad, { countries: service.getCountries(prices, -20) });
    expect(discord.send).toHaveBeenCalledWith(3, message, { asin: "B0X" });
  });

  it("builds the embed the deal check extends, one field per country", () => {
    const service = new AmazonCountryOutlierDiscordService(fakeDiscordChannelService().service);
    const prices = [buildListingPrice({ value: 60, url: "de" }), buildListingPrice({ value: 100, url: "pl" })];

    const values = service.buildEmbed(buildAd(), prices, -40).fields.map(({ value }) => value);

    expect(values).toEqual(["[60.00 PLN](de) *(-40%)*", "[100.00 PLN](pl)"]);
    expect(service.buildEmbed(buildAd(), prices).fields[0].value).toBe("[60.00 PLN](de)");
  });
});
