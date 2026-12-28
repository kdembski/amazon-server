import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { AmazonPriceDropTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonPriceDropTextBuilder";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonPriceDropDiscordService {
  private service;
  private messageBuilder;
  private textBuilder;

  constructor(
    service = new DiscordChannelService(),
    messageBuilder = new AmazonAdMessageBuilder(),
    textBuilder = new AmazonPriceDropTextBuilder()
  ) {
    this.service = service;
    this.messageBuilder = messageBuilder;
    this.textBuilder = textBuilder;
  }

  async send(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    const message = this.messageBuilder.build(ad, { countries: this.textBuilder.getCountries(countryPrices) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }
}
