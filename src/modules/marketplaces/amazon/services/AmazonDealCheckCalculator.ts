import _ from "lodash";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckPrice,
  DealCheckValuedOffer,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check";

const ALLEGRO_WEIGHT = 2;
// The weight of the estimate against one offer in the sale price.
const ESTIMATE_WEIGHT = 1;
const USED_DISCOUNT_PERCENT = 50;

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
    const price = this.getPrice(offers, output.quantity);
    const sale = this.getSale(price, offers.length, output.estimate, sources.details?.used ?? false);
    const answer = { ...output, price, sale, cost, commission };
    if (sale === null || cost === null || cost <= 0) {
      return { ...answer, verdict: "MOŻE", profit: null, roi: null };
    }

    const profit = sale * (1 - commission / 100) - cost;
    const roi = (profit / cost) * 100;
    return { ...answer, verdict: this.getVerdict(profit, roi), profit: round(profit, 2), roi: round(roi, 1) };
  }

  // The weighted mean of the offers' prices per the product's quantity; Allegro, where the product is resold, weighs more.
  private getPrice(offers: DealCheckValuedOffer[], quantity: number) {
    if (!offers.length) return null;
    const weighted = offers.map((offer) => ({
      value: (offer.price * quantity) / offer.quantity,
      weight: this.isAllegro(offer) ? ALLEGRO_WEIGHT : 1,
    }));
    return round(_.sumBy(weighted, ({ value, weight }) => value * weight) / _.sumBy(weighted, "weight"), 2);
  }

  private isAllegro({ marketplace }: DealCheckValuedOffer) {
    return marketplace?.toLowerCase() === "allegro";
  }

  // The middle of the estimate moved towards the offers' price, the more offers, the closer; a used product is cheaper.
  private getSale(price: number | null, count: number, estimate: number[], used: boolean) {
    const guess = estimate.length ? _.mean(estimate) : null;
    const prices = [
      ...(price === null ? [] : [{ value: price, weight: count }]),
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
