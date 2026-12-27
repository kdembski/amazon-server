import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";

export class AnomalyEvaluator {
  isReportable(prices: ListingPrice[]) {
    return prices[0].country.active && prices[0].reportable;
  }

  // Prices are newest first: the newest must be at least `dropPercent` below the lowest older one.
  isBelowLowestOlder(prices: ListingPrice[], dropPercent: number) {
    const first = prices[0].value;
    if (prices.length < 2) return false;

    const lowest = prices
      .slice(1)
      .map((price) => price.value)
      .reduce((min, value) => (value.lt(min) ? value : min));
    return first.lte(lowest.times(1 - dropPercent / 100));
  }
}
