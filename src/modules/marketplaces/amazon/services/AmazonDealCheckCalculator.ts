import _ from "lodash";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { getScaledPrice } from "@/modules/marketplaces/amazon/helpers/deal-check-scaled-price";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckPrice,
  DealCheckValuedOffer,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check.types";

// The weight of the estimate in the sale price, half of an offer rated 5 for match and quality.
const ESTIMATE_WEIGHT = 0.5;
const USED_DISCOUNT_PERCENT = 50;
// The weight of an offer of a quantity farthest from the product's, against 1 for the product's quantity.
const MIN_QUANTITY_WEIGHT = 0.5;
// The most times cheaper or dearer than the offers' median an offer counts as in its price factor.
const CHEAPER_RATIO_LIMIT = 2;
const DEARER_RATIO_LIMIT = 4;
// The power of the price factor of an offer matched at 5, cheaper or dearer.
const PRICE_EXPONENT = 4;
const MAX_RATING = 5;
const BUY_MIN_PROFIT = 20;
const BUY_MIN_ROI = 120;
const MAYBE_MIN_PROFIT = 10;
const MAYBE_MIN_ROI = 40;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

interface WeightedPrice {
  value: number;
  weight: number;
}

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
    const estimates = output.estimate.length ? [{ value: _.mean(output.estimate), weight: ESTIMATE_WEIGHT }] : [];
    const { price, weight } = this.getPrice(offers, output.quantity, estimates);
    const sale = this.getSale(price, weight, estimates, sources.details?.used ?? false);
    const answer = { ...output, price, sale, cost, commission };
    if (sale === null || cost === null || cost <= 0) {
      return { ...answer, verdict: "MOŻE", profit: null, roi: null };
    }

    const profit = sale * (1 - commission / 100) - cost;
    const roi = (profit / cost) * 100;
    return { ...answer, verdict: this.getVerdict(profit, roi), profit: round(profit, 2), roi: round(roi, 1) };
  }

  // The mean of the offers' prices scaled to the product's quantity, weighted by their ratings and then by their price
  // factor. weight is the sum of the final weights.
  private getPrice(offers: DealCheckValuedOffer[], quantity: number, estimates: WeightedPrice[]) {
    const prices = offers.map((offer) => this.getWeightedPrice(offer, quantity));
    if (!_.sumBy(prices, "weight")) return { price: null, weight: 0 };

    // The price factor compares each offer with the weighted median of the offers and the estimate, so a lone offer has
    // a reference and an outlier does not shift it.
    const median = this.getWeightedMedian([...prices, ...estimates]);
    const weighted = prices.map((price) => {
      return { ...price, weight: price.weight * this.getPriceFactor(price.value, median, price.match) };
    });
    return { price: round(this.getWeightedMean(weighted), 2), weight: _.sumBy(weighted, "weight") };
  }

  // A rating of 0 drops the offer and match counts squared. An offer of another quantity loses weight linearly with the
  // ratio of the smaller quantity to the larger, down to MIN_QUANTITY_WEIGHT.
  private getWeightedPrice(offer: DealCheckValuedOffer, quantity: number) {
    const value = getScaledPrice(offer.price, offer.quantity, quantity);
    const match = offer.match / MAX_RATING;
    const near = Math.min(offer.quantity, quantity) / Math.max(offer.quantity, quantity);
    const quantityWeight = MIN_QUANTITY_WEIGHT + (1 - MIN_QUANTITY_WEIGHT) * near;
    return { value, match, weight: match ** 2 * (offer.quality / MAX_RATING) * quantityWeight };
  }

  // A cheaper offer gains the more the surer its match; a dearer one loses at least fully and the more the weaker its
  // match, so a dear offer of another product counts least.
  private getPriceFactor(value: number, median: number, match: number) {
    const ratio = _.clamp(
      value > 0 ? median / value : CHEAPER_RATIO_LIMIT,
      1 / DEARER_RATIO_LIMIT,
      CHEAPER_RATIO_LIMIT
    );
    return ratio ** (PRICE_EXPONENT * (ratio > 1 ? match : 2 - match));
  }

  // The lowest value at which the weights of it and the cheaper values reach half of all weights.
  private getWeightedMedian(prices: WeightedPrice[]) {
    const half = _.sumBy(prices, "weight") / 2;
    let sum = 0;
    return _.sortBy(prices, "value").find(({ weight }) => (sum += weight) >= half)!.value;
  }

  private getWeightedMean(prices: WeightedPrice[]) {
    return _.sumBy(prices, ({ value, weight }) => value * weight) / _.sumBy(prices, "weight");
  }

  // The middle of the estimate moved towards the offers' price by their weight; a used product is cheaper.
  private getSale(price: number | null, weight: number, estimates: WeightedPrice[], used: boolean) {
    const prices = [...(price === null ? [] : [{ value: price, weight }]), ...estimates];
    if (!prices.length) return null;

    const sale = this.getWeightedMean(prices);
    return round(used ? sale * (1 - USED_DISCOUNT_PERCENT / 100) : sale, 1);
  }

  private getVerdict(profit: number, roi: number): DealCheckVerdict {
    if (profit >= BUY_MIN_PROFIT && roi >= BUY_MIN_ROI) return "KUPUJ";
    if (profit >= MAYBE_MIN_PROFIT && roi >= MAYBE_MIN_ROI) return "MOŻE";
    return "NIE";
  }
}
