import _ from "lodash";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckPrice,
  DealCheckValuedOffer,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check";

// The weight of the estimate in the sale price, half of an offer rated 5 for match and credibility.
const ESTIMATE_WEIGHT = 0.5;
const USED_DISCOUNT_PERCENT = 50;
// Below 1, so each further piece is worth less than the previous one.
const QUANTITY_EXPONENT = 0.9;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export class AmazonDealCheckCalculator {
  private exchangeRates;

  constructor(exchangeRates = new CurrencyExchangeRateService()) {
    this.exchangeRates = exchangeRates;
  }

  // The cheapest price in PLN; a price without a stored rate is skipped.
  async getCost(prices: DealCheckPrice[]) {
    const rates = await this.exchangeRates.getPlnRates();
    const values = prices.flatMap(({ value, currency }) => {
      if (currency === "PLN") return [value];
      const rate = rates.find(({ source }) => source.code === currency);
      return rate ? [value * Number(rate.value)] : [];
    });
    return values.length ? round(Math.min(...values), 2) : null;
  }

  // Without a sale price or a cost the listing still needs a look, so the verdict is MOŻE.
  getAnswer({ output, offers, sources }: DealCheckAnalysis, cost: number | null, commission: number): DealCheckAnswer {
    const { price, weight } = this.getPrice(offers, output.quantity);
    const sale = this.getSale(price, weight, output.estimate, sources.details?.used ?? false);
    const answer = { ...output, price, sale, cost, commission };
    if (sale === null || cost === null || cost <= 0) {
      return { ...answer, verdict: "MOŻE", profit: null, roi: null };
    }

    const profit = sale * (1 - commission / 100) - cost;
    const roi = (profit / cost) * 100;
    return { ...answer, verdict: this.getVerdict(profit, roi), profit: round(profit, 2), roi: round(roi, 1) };
  }

  // The mean of the offers' prices scaled to the product's quantity, weighted by their ratings; a rating of 1 drops the
  // offer and match counts squared. weight is the sum of the offers' weights.
  private getPrice(offers: DealCheckValuedOffer[], quantity: number) {
    const prices = offers.map((offer) => {
      const value = offer.price * (quantity / offer.quantity) ** QUANTITY_EXPONENT;
      return { value, weight: ((offer.match - 1) / 4) ** 2 * ((offer.credibility - 1) / 4) };
    });
    const weight = _.sumBy(prices, "weight");
    if (!weight) return { price: null, weight };
    return { price: round(_.sumBy(prices, (price) => price.value * price.weight) / weight, 2), weight };
  }

  // The middle of the estimate moved towards the offers' price by their weight; a used product is cheaper.
  private getSale(price: number | null, weight: number, estimate: number[], used: boolean) {
    const guess = estimate.length ? _.mean(estimate) : null;
    const prices = [
      ...(price === null ? [] : [{ value: price, weight }]),
      ...(guess === null ? [] : [{ value: guess, weight: ESTIMATE_WEIGHT }]),
    ];
    if (!prices.length) return null;

    const sale = _.sumBy(prices, ({ value, weight }) => value * weight) / _.sumBy(prices, "weight");
    return round(used ? sale * (1 - USED_DISCOUNT_PERCENT / 100) : sale, 2);
  }

  private getVerdict(profit: number, roi: number): DealCheckVerdict {
    if (profit >= 20 && roi >= 120) return "KUPUJ";
    if (profit >= 10 && roi >= 40) return "MOŻE";
    return "NIE";
  }
}
