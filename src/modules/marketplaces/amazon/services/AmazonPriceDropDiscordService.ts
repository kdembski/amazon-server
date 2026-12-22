import { ICON_GAP, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdEmbedBuilder";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { NumberFormatter } from "@/shared/utils/NumberFormatter";
import { format } from "date-fns";
import { ListingPrice } from "@/modules/anomalies/types/listing-price";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";

export class AmazonPriceDropDiscordService {
  private service;
  private embedBuilder;
  private messageBuilder;

  constructor(
    service = new DiscordChannelService(),
    embedBuilder = new AmazonAdEmbedBuilder(),
    messageBuilder = new AmazonAdMessageBuilder()
  ) {
    this.service = service;
    this.embedBuilder = embedBuilder;
    this.messageBuilder = messageBuilder;
  }

  async send(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][], channelId: number) {
    const message = this.messageBuilder.build(ad, { countries: this.getCountries(countryPrices) });
    await this.service.send(channelId, message, { asin: ad.asin });
  }

  // One text per country, its flag before the first line.
  getCountries(countryPrices: ListingPrice[][]) {
    return countryPrices.map((countryHistory) => {
      const flag = getFlag(countryHistory[0].country.code);
      return `${flag}${ICON_GAP}${this.getLines(countryHistory).join("\n")}`;
    });
  }

  buildEmbed(ad: AmazonAdSelectDto, countryPrices: ListingPrice[][]) {
    const fields = countryPrices.map((countryHistory) => ({
      name: countryHistory[0].country.name,
      value: this.getLines(countryHistory).join("\n"),
    }));
    return this.embedBuilder.build(ad, fields);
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
        const text = this.getFullText(withCurrency, this.getDifference(value, prices, i));
        return i === 0 ? `${date} – [${text}](${price.url})` : `${date} – ${text}`;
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
