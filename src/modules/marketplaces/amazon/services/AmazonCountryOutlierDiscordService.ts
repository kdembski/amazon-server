import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { AmazonCountryOutlierTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonCountryOutlierTextBuilder";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonCountryOutlierDiscordService {
  private service;
  private messageBuilder;
  private textBuilder;

  constructor(
    service = new DiscordChannelService(),
    messageBuilder = new AmazonAdMessageBuilder(),
    textBuilder = new AmazonCountryOutlierTextBuilder()
  ) {
    this.service = service;
    this.messageBuilder = messageBuilder;
    this.textBuilder = textBuilder;
  }

  async send(ad: AmazonAdSelectDto, prices: ListingPrice[], channelId: number, difference?: number) {
    const message = this.messageBuilder.build(ad, { countries: this.textBuilder.getCountries(prices, difference) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }
}
