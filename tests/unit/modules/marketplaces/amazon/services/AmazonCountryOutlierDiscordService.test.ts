import { describe, expect, it } from "vitest";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { AmazonCountryOutlierTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonCountryOutlierTextBuilder";
import { AmazonCountryOutlierDiscordService } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierDiscordService";
import { buildAd, buildListingPrice } from "@tests/support/factories";
import { fakeDiscordChannelService } from "@tests/support/fakes";

describe("AmazonCountryOutlierDiscordService", () => {
  it("sends the message of the ad with the country texts", async () => {
    const discord = fakeDiscordChannelService();
    const service = new AmazonCountryOutlierDiscordService(discord.service);
    const ad = buildAd({ asin: "B0X" });
    const prices = [buildListingPrice({ value: 10 }), buildListingPrice({ value: 50 })];

    await service.send(ad, prices, 3, -20);

    const message = new AmazonAdMessageBuilder().build(ad, { countries: new AmazonCountryOutlierTextBuilder().getCountries(prices, -20) });
    expect(discord.send).toHaveBeenCalledWith(3, message, { asin: "B0X" });
  });
});
