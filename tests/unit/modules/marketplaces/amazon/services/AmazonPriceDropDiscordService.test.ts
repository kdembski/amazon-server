import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { AmazonPriceDropDiscordService } from "@/modules/marketplaces/amazon/services/AmazonPriceDropDiscordService";
import { buildAd, buildListingPrice } from "../../../../../support/factories";
import { fakeDiscordChannelService } from "../../../../../support/fakes";

const build = (channel = fakeDiscordChannelService()) => new AmazonPriceDropDiscordService(channel.service);

describe("AmazonPriceDropDiscordService", () => {
  it("renders the flag and country name, then the price history oldest-first with a link on the newest price", () => {
    const country = { name: "Niemcy", code: "de", currencyCode: "EUR" };
    const newest = buildListingPrice({
      value: 50,
      url: "https://www.amazon.de/dp/B0X",
      country,
      createdAt: new Date("2026-01-02T10:00:00"),
    });
    const older = buildListingPrice({ value: 100, country, createdAt: new Date("2026-01-01T09:30:00") });

    const newestDate = format(newest.createdAt, "d MMM HH:mm");
    const olderDate = format(older.createdAt, "d MMM HH:mm");
    expect(build().getCountries([[newest, older]])).toEqual([
      [
        "<:flag_de:1584841945480433735> \u2009Niemcy",
        `${olderDate} – 100.00 EUR`,
        `${newestDate} – [**50.00 EUR**](https://www.amazon.de/dp/B0X) (-50%)`,
      ].join("\n"),
    ]);
  });

  it("gives one text per country", () => {
    const pl = buildListingPrice();
    const de = buildListingPrice({ country: { name: "Germany", code: "de", currencyCode: "EUR" } });

    expect(build().getCountries([[pl], [de]])).toHaveLength(2);
  });

  it("sends the message of the ad with the country texts to the given channel", async () => {
    const discord = fakeDiscordChannelService();
    const service = build(discord);
    const ad = buildAd({ asin: "B0X" });
    const countryPrices = [[buildListingPrice({ value: 40 }), buildListingPrice({ value: 100 })]];

    await service.send(ad, countryPrices, 9);

    const message = new AmazonAdMessageBuilder().build(ad, { countries: service.getCountries(countryPrices) });
    expect(discord.send).toHaveBeenCalledWith(9, message, { asin: "B0X" });
  });

  it("shows the difference rounded to whole percents, none when it rounds to 0 or for the oldest price", () => {
    const createdAt = new Date("2026-01-01T09:30:00");
    const country = { name: "Niemcy", code: "de", currencyCode: "EUR" };
    const prices = [33, 100, 100.2].map((value) => buildListingPrice({ value, url: "https://a.de", country, createdAt }));

    const date = format(createdAt, "d MMM HH:mm");
    expect(build().getCountries([prices])[0].split("\n").slice(1)).toEqual([
      `${date} – 100.20 EUR`,
      `${date} – 100.00 EUR`,
      `${date} – [**33.00 EUR**](https://a.de) (-67%)`,
    ]);
  });

  it("renders only price changes, dated when each price first appeared", () => {
    const country = { name: "Niemcy", code: "de", currencyCode: "EUR" };
    const at = (hour: number) => new Date(2026, 0, 1, hour);
    const history = [
      [50, 14],
      [100, 12],
      [100, 10],
      [80, 9],
      [100, 8],
    ].map(([value, hour]) =>
      buildListingPrice({
        value,
        country,
        url: "https://www.amazon.de/dp/B0X",
        createdAt: at(hour),
      })
    );

    const date = (hour: number) => format(at(hour), "d MMM HH:mm");
    expect(build().getCountries([history])[0]).toBe(
      [
        "<:flag_de:1584841945480433735> \u2009Niemcy",
        `${date(8)} – 100.00 EUR`,
        `${date(9)} – 80.00 EUR (-20%)`,
        `${date(10)} – 100.00 EUR (25%)`,
        `${date(14)} – [**50.00 EUR**](https://www.amazon.de/dp/B0X) (-50%)`,
      ].join("\n")
    );
  });
});
