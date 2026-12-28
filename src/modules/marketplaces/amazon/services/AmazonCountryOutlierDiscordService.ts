import { ICON_GAP, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { NumberFormatter } from "@/shared/common/utils/NumberFormatter";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonCountryOutlierDiscordService {
  private service;
  private messageBuilder;

  constructor(service = new DiscordChannelService(), messageBuilder = new AmazonAdMessageBuilder()) {
    this.service = service;
    this.messageBuilder = messageBuilder;
  }

  async send(ad: AmazonAdSelectDto, prices: ListingPrice[], channelId: number, difference?: number) {
    const message = this.messageBuilder.build(ad, { countries: this.getCountries(prices, difference) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }

  // The prices are in PLN, cheapest first: only the cheapest one is bold and linked, with its drop.
  getCountries(prices: ListingPrice[], difference?: number) {
    const lines = prices.map((price, i) => {
      const flag = getFlag(price.country.code);
      const value = `${NumberFormatter.round(price.value, 2)} PLN`;
      if (i > 0) return `${flag}${ICON_GAP}${value}`;
      return `${flag}${ICON_GAP}[**${value}**](${price.url})${difference ? ` (${difference}%)` : ""}`;
    });
    return [lines.join("\n")];
  }
}
