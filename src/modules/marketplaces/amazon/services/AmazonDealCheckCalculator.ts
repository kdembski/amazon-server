import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import {
  DealCheckAnswer,
  DealCheckOutput,
  DealCheckPrice,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check";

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
    return values.length ? Number(Math.min(...values).toFixed(2)) : null;
  }

  // Without a sale price or a cost the listing still needs a look, so the verdict is MOŻE.
  getAnswer(output: DealCheckOutput, cost: number | null, commission: number): DealCheckAnswer {
    const { sale } = output;
    if (sale === null || cost === null || cost <= 0) {
      return { ...output, verdict: "MOŻE", cost, profit: null, roi: null, commission };
    }

    const profit = sale * (1 - commission / 100) - cost;
    const roi = (profit / cost) * 100;
    return {
      ...output,
      verdict: this.getVerdict(profit, roi),
      cost,
      profit: Number(profit.toFixed(2)),
      roi: Number(roi.toFixed(1)),
      commission,
    };
  }

  private getVerdict(profit: number, roi: number): DealCheckVerdict {
    if (profit >= 20 && roi >= 120) return "KUPUJ";
    if (profit >= 10 && roi >= 40) return "MOŻE";
    return "NIE";
  }
}
