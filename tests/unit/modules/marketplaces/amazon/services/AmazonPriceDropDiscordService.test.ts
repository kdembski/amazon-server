import { describe, expect, it } from "vitest";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { AmazonPriceDropTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonPriceDropTextBuilder";
import { AmazonPriceDropDiscordService } from "@/modules/marketplaces/amazon/services/AmazonPriceDropDiscordService";
import { buildAd, buildListingPrice } from "@tests/support/factories";
import { fakeDiscordChannelService } from "@tests/support/fakes";

describe("AmazonPriceDropDiscordService", () => {
  it("sends the message of the ad with the country texts to the given channel", async () => {
    const discord = fakeDiscordChannelService();
    const service = new AmazonPriceDropDiscordService(discord.service);
    const ad = buildAd({ asin: "B0X" });
    const countryPrices = [[buildListingPrice({ value: 40 }), buildListingPrice({ value: 100 })]];

    await service.send(ad, countryPrices, 9);

    const message = new AmazonAdMessageBuilder().build(ad, { countries: new AmazonPriceDropTextBuilder().getCountries(countryPrices) });
    expect(discord.send).toHaveBeenCalledWith(9, message, { asin: "B0X" });
  });
});
