import { CountryOutlierReporterI } from "@/modules/anomalies/country-outlier/interfaces/CountryOutlierReporterI";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonCountryOutlierTextBuilder } from "@/modules/marketplaces/amazon/builders/AmazonCountryOutlierTextBuilder";
import { AmazonCountryOutlierDiscordService } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierDiscordService";
import { AmazonCountryOutlierReportRepository } from "@/modules/marketplaces/amazon/repositories/AmazonCountryOutlierReportRepository";
import { AmazonDealCheckService } from "@/modules/marketplaces/amazon/services/AmazonDealCheckService";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";

export class AmazonCountryOutlierReporter
  implements CountryOutlierReporterI<AmazonAdSelectDto>
{
  private businessLogService;
  private discordService;
  private reportRepository;
  private dealCheckService;
  private textBuilder;

  constructor(
    businessLogService = new BusinessLogService(),
    discordService = new AmazonCountryOutlierDiscordService(),
    reportRepository = new AmazonCountryOutlierReportRepository(),
    dealCheckService = AmazonDealCheckService.getInstance(),
    textBuilder = new AmazonCountryOutlierTextBuilder()
  ) {
    this.businessLogService = businessLogService;
    this.discordService = discordService;
    this.reportRepository = reportRepository;
    this.dealCheckService = dealCheckService;
    this.textBuilder = textBuilder;
  }

  getReportedPrice(ad: AmazonAdSelectDto, price: ListingPrice) {
    return this.reportRepository.getValue(ad.id, price.country.id);
  }

  setReportedPrice(ad: AmazonAdSelectDto, price: ListingPrice) {
    return this.reportRepository.set(ad.id, price.country.id, price.value);
  }

  async report(ad: AmazonAdSelectDto, prices: ListingPrice[], channelId: number, difference?: number) {
    await this.log(ad, prices, channelId);
    await this.discordService.send(ad, prices, channelId, difference);
  }

  // The prices are in PLN already.
  async checkDeal(ad: AmazonAdSelectDto, prices: ListingPrice[], channelId: number, difference?: number) {
    const dealPrices = prices.map((price) => ({
      value: price.value.toNumber(),
      currency: "PLN",
    }));
    const countries = this.textBuilder.getCountries(prices, difference);
    await this.log(ad, prices, channelId);
    this.dealCheckService.check(ad, dealPrices, countries, channelId);
  }

  private async log(ad: AmazonAdSelectDto, prices: ListingPrice[], channelId: number) {
    await this.businessLogService.creatable.create({
      type: "country_outlier_sent",
      marketplace: "amazon",
      data: {
        asin: ad.asin,
        name: ad.name,
        channel: String(channelId),
        prices: prices.map((price) => ({
          country: price.country.code,
          value: price.value.toString(),
        })),
      },
    });
  }
}
