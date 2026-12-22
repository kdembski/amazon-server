import { ICON_GAP, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { NumberFormatter } from "@/shared/utils/NumberFormatter";
import { format } from "date-fns";
import { ListingPrice } from "@/modules/anomalies/types/listing-price";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonPriceDropDiscordService {
  private service;
  private messageBuilder;

  constructor(service = new DiscordChannelService(), messageBuilder = new AmazonAdMessageBuilder()) {
    this.service = service;
    this.messageBuilder = messageBuilder;
  }

  async send(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    const message = this.messageBuilder.build(ad, { countries: this.getCountries(countryPrices) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }

  // One text per country: its flag and name, then the prices.
  getCountries(countryPrices: ListingPrice[][]) {
    return countryPrices.map((countryHistory) => {
      const { code, name } = countryHistory[0].country;
      // Country names start with their Unicode flag, replaced by the server emoji.
      const label = name.replace(/^[\u{1F1E6}-\u{1F1FF}]{2}\s*/u, "");
      return [`${getFlag(code)}${ICON_GAP}${label}`, ...this.getLines(countryHistory)].join("\n");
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
        const withCurrency = this.getValueWithCurrency(value, currencyCode);
        const linked = i === 0 ? `[${withCurrency}](${price.url})` : withCurrency;
        return `${date} – ${this.getFullText(linked, this.getDifference(value, prices, i))}`;
      })
      .reverse();
  }

  // Prices are newest first: keeps the newest one and the oldest price of every run of equal prices.
  getPriceChanges(prices: ListingPrice[]) {
    return prices.filter(
      (price, i) => i === 0 || !prices[i + 1]?.value.equals(price.value)
    );
  }

  getDifference(value: number, prices: ListingPrice[], i: number) {
    const nextValue = prices[i + 1]?.value.toNumber();
    if (!nextValue) return;

    return Math.round(((value - nextValue) * 100) / nextValue);
  }

  getValueWithCurrency(value: number, currencyCode: string) {
    return `**${NumberFormatter.round(value, 2)} ${currencyCode}**`;
  }

  getFullText(withCurrency: string, difference?: number) {
    return difference
      ? `${withCurrency} (${difference}%)`
      : `${withCurrency}`;
  }
}
