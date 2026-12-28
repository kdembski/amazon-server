import { ICON_GAP, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { NumberFormatter } from "@/shared/common/utils/NumberFormatter";
import { format } from "date-fns";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";

export class AmazonPriceDropTextBuilder {
  // One text per country: its flag and name, then the prices.
  getCountries(countryPrices: ListingPrice[][]) {
    return countryPrices.map((countryHistory) => {
      const { code, name } = countryHistory[0].country;
      return [`${getFlag(code)}${ICON_GAP}${name}`, ...this.getLines(countryHistory)].join("\n");
    });
  }

  // Oldest first, the newest price linked.
  private getLines(countryHistory: ListingPrice[]) {
    const prices = this.getPriceChanges(countryHistory);
    const { currencyCode } = prices[0].country;
    return prices
      .map((price, i) => {
        const date = format(price.createdAt, "d MMM HH:mm");
        const value = price.value.toNumber();
        const withCurrency = `${NumberFormatter.round(value, 2)} ${currencyCode}`;
        const linked = i === 0 ? `[**${withCurrency}**](${price.url})` : withCurrency;
        return `${date} – ${this.withDifference(linked, this.getDifference(value, prices, i))}`;
      })
      .reverse();
  }

  // Prices are newest first: keeps the newest one and the oldest price of every run of equal prices.
  private getPriceChanges(prices: ListingPrice[]) {
    return prices.filter(
      (price, i) => i === 0 || !prices[i + 1]?.value.equals(price.value)
    );
  }

  private getDifference(value: number, prices: ListingPrice[], i: number) {
    const nextValue = prices[i + 1]?.value.toNumber();
    if (!nextValue) return;

    return Math.round(((value - nextValue) * 100) / nextValue);
  }

  private withDifference(text: string, difference?: number) {
    return difference ? `${text} (${difference}%)` : text;
  }
}
