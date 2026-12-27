import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AnomalyEvaluator } from "@/modules/anomalies/shared/AnomalyEvaluator";

export class CountryOutlierEvaluator extends AnomalyEvaluator {
  // Compares the first (cheapest) price with the median of the others weighted n..1 from the cheapest.
  isBelowMedian(prices: ListingPrice[], belowMedianPercent: number) {
    const [first, ...rest] = prices;
    const median = this.getWeightedMedian(rest);

    return first.value.lte(median.times(1 - belowMedianPercent / 100));
  }

  // Prices are [newest, lowestOlder?] of one country.
  isAtLowest([newest, lowest]: ListingPrice[]) {
    return !lowest || newest.value.lte(lowest.value);
  }

  // `min` is inclusive and `max` exclusive, so adjacent ranges do not overlap.
  isInRange(prices: ListingPrice[], min?: number, max?: number) {
    const price = prices[0].value;
    return (min === undefined || price.gte(min)) && (max === undefined || price.lt(max));
  }

  // A cumulative weight of exactly half averages the price with the next one.
  private getWeightedMedian(prices: ListingPrice[]) {
    const values = prices
      .map((price) => price.value)
      .sort((a, b) => a.comparedTo(b));
    const weights = values.map((_value, rank) => values.length - rank);
    const half = weights.reduce((sum, value) => sum + value, 0) / 2;
    let cumulative = 0;

    const index = weights.findIndex((value) => (cumulative += value) >= half);
    return cumulative === half
      ? values[index].plus(values[index + 1]).div(2)
      : values[index];
  }
}
