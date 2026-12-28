import { PriceDropReporterI } from "@/modules/anomalies/price-drop/interfaces/PriceDropReporterI";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonPriceDropTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonPriceDropTextBuilder";
import { AmazonPriceDropDiscordService } from "@/modules/marketplaces/amazon/services/AmazonPriceDropDiscordService";
import { AmazonDealCheckService } from "@/modules/marketplaces/amazon/services/AmazonDealCheckService";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";

export class AmazonPriceDropReporter
  implements PriceDropReporterI<AmazonAdSelectDto>
{
  private businessLogService;
  private discordService;
  private dealCheckService;
  private textBuilder;

  constructor(
    businessLogService = new BusinessLogService(),
    discordService = new AmazonPriceDropDiscordService(),
    dealCheckService = AmazonDealCheckService.getInstance(),
    textBuilder = new AmazonPriceDropTextBuilder()
  ) {
    this.businessLogService = businessLogService;
    this.discordService = discordService;
    this.dealCheckService = dealCheckService;
    this.textBuilder = textBuilder;
  }

  async report(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    await this.log(ad, countryPrices, channelId);
    await this.discordService.send(ad, countryPrices, channelId);
  }

  // The newest price of each matched country, in its own currency.
  async checkDeal(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    const dealPrices = countryPrices.map(([newest]) => ({
      value: newest.value.toNumber(),
      currency: newest.country.currencyCode,
    }));
    const countries = this.textBuilder.getCountries(countryPrices);
    await this.log(ad, countryPrices, channelId);
    this.dealCheckService.check(ad, dealPrices, countries, channelId);
  }

  private async log(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    await this.businessLogService.creatable.create({
      type: "price_drop_sent",
      marketplace: "amazon",
      data: {
        asin: ad.asin,
        name: ad.name,
        channel: String(channelId),
        prices: countryPrices.map(([newest]) => ({
          country: newest.country.code,
          value: newest.value.toString(),
          currency: newest.country.currencyCode,
        })),
      },
    });
  }
}
