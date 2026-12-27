import { AnomalyManagerI } from "@/modules/anomalies/shared/interfaces/AnomalyManagerI";
import { PriceDropReporterI } from "@/modules/anomalies/price-drop/interfaces/PriceDropReporterI";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { PriceDropRuleMatcher } from "@/modules/anomalies/price-drop/PriceDropRuleMatcher";

export class PriceDropManager<T> implements AnomalyManagerI<T> {
  private reporter;
  private ruleMatcher;

  constructor(
    reporter: PriceDropReporterI<T>,
    ruleMatcher = new PriceDropRuleMatcher()
  ) {
    this.reporter = reporter;
    this.ruleMatcher = ruleMatcher;
  }

  async check(listing: T, countryPrices: ListingPrice[][]) {
    const matches = await this.ruleMatcher.getMatches(countryPrices);
    for (const { channelId, dealCheck } of matches.channels) {
      if (dealCheck) await this.reporter.checkDeal(listing, matches.countryPrices, channelId);
      else await this.reporter.report(listing, matches.countryPrices, channelId);
    }
  }
}
