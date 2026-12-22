import { ICON_GAP, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdEmbedBuilder";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { NumberFormatter } from "@/shared/utils/NumberFormatter";
import { ListingPrice } from "@/modules/anomalies/types/listing-price";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonCountryOutlierDiscordService {
  private service;
  private embedBuilder;
  private messageBuilder;

  constructor(
    service = new DiscordChannelService(),
    embedBuilder = new AmazonAdEmbedBuilder(),
    messageBuilder = new AmazonAdMessageBuilder()
  ) {
    this.service = service;
    this.embedBuilder = embedBuilder;
    this.messageBuilder = messageBuilder;
  }

  async send(
    channelId: number,
    ad: AmazonAdSelectDto,
    prices: ListingPrice[],
    difference?: number
  ) {
    const message = this.messageBuilder.build(ad, { countries: this.getCountries(prices, difference) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }

  // The prices are in PLN, cheapest first: only the cheapest one is bold and linked, with its drop.
  getCountries(prices: ListingPrice[], difference?: number) {
    const lines = prices.map((price, i) => {
      const flag = getFlag(price.country.code);
      const value = `${NumberFormatter.round(price.value, 2)} zł`;
      if (i) return `${flag}${ICON_GAP}${value}`;
      return `[${flag}${ICON_GAP}**${value}**](${price.url})${difference ? ` (${difference}%)` : ""}`;
    });
    return [lines.join("\n")];
  }

  buildEmbed(ad: AmazonAdSelectDto, prices: ListingPrice[], difference?: number) {
    const fields = prices.map((price, i) => {
      const link = `[${NumberFormatter.round(price.value, 2)} PLN](${price.url})`;
      return {
        name: price.country.name,
        value: i === 0 && difference ? `${link} *(${difference}%)*` : link,
      };
    });
    return this.embedBuilder.build(ad, fields);
  }
}
