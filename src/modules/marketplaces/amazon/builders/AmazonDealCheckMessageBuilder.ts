import _ from "lodash";
import { getScaledPrice } from "@/modules/marketplaces/amazon/helpers/deal-check-scaled-price";
import { EMOJIS, ICON_GAP, formatEmoji } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { getDealCheckSite } from "@/modules/marketplaces/amazon/helpers/deal-check-sites";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckValuedOffer,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check.types";

// NIE is never posted.
const VERDICT_ICONS: Record<DealCheckVerdict, string> = {
  KUPUJ: formatEmoji(EMOJIS.check),
  MOŻE: formatEmoji(EMOJIS.question),
  NIE: "❌",
};
// Discord rejects a message whose texts exceed 4000 characters.
const MAX_TEXT_LENGTH = 4000;
const OFFERS_LEGEND = "-# Serwis / Cena / Ilość / Zgodność / Jakość";
const MAX_OFFERS = 5;

const money = (value: number) => `${value.toFixed(2)} PLN`;

// The ad message of a deal check: verdict, product details, valuation and the offers it priced from.
export class AmazonDealCheckMessageBuilder {
  private adBuilder;

  constructor(adBuilder = new AmazonAdMessageBuilder()) {
    this.adBuilder = adBuilder;
  }

  // The best matched offers, then of the best quality, then the cheapest, go cheapest first for the product's quantity.
  // A Ceneo link alone takes about 700 characters, so the most expensive offers lose their links until the texts fit.
  build(ad: AmazonAdSelectDto, countries: string[], answer: DealCheckAnswer, analysis: DealCheckAnalysis) {
    const offers = this.getBestOffers(analysis.offers, answer.quantity);
    const getMessage = (links: number) => {
      return {
        header: `${VERDICT_ICONS[answer.verdict]}\u2002**${answer.verdict}**`,
        details: this.getDetails(ad, answer, analysis),
        countries,
        sections: _.compact([this.getValuation(answer), this.getOffers(offers, answer, links)]),
        query: answer.queries[0] ?? ad.name,
      };
    };

    let links = offers.length;
    let message = getMessage(links);
    while (links && this.adBuilder.getTextLength(ad, message) > MAX_TEXT_LENGTH) message = getMessage(--links);

    return this.adBuilder.build(ad, message);
  }

  private getBestOffers(offers: DealCheckValuedOffer[], quantity: number) {
    const scaled = (offer: DealCheckValuedOffer) => getScaledPrice(offer.price, offer.quantity, quantity);
    const best = _.orderBy(offers, ["match", "quality", scaled], ["desc", "desc", "asc"]).slice(0, MAX_OFFERS);
    return _.sortBy(best, scaled);
  }

  private getDetails(ad: AmazonAdSelectDto, { quantity, unit }: DealCheckAnswer, { sources }: DealCheckAnalysis) {
    const { brand, model } = sources.details ?? {};
    return _.compact([ad.asin, brand, model, `${quantity} ${unit}`]);
  }

  private getValuation({ sale, estimate }: DealCheckAnswer) {
    const range = this.getEstimate(estimate);
    const lines = _.compact([sale !== null && `Wycena: **${money(sale)}**`, range && `Szacunek AI: ${range}`]);
    return lines.length ? lines.join("\n") : null;
  }

  private getEstimate([min, max]: number[]) {
    if (min === undefined) return null;
    if (max === undefined || max === min) return money(min);
    return `${min.toFixed(2)} – ${money(max)}`;
  }

  // The first `links` offers keep their links.
  private getOffers(offers: DealCheckValuedOffer[], { unit }: DealCheckAnswer, links: number) {
    if (!offers.length) return null;
    const lines = offers.map(({ site, price, url, quantity, match, quality }, i) => {
      const icon = getDealCheckSite(site)?.icon;
      const label = `${icon ? formatEmoji(icon) : site}${ICON_GAP}${money(price)}`;
      const priced = url && i < links ? `[${label}](${url})` : label;
      return `${priced}\u2002${quantity} ${unit}\u2002${match}/5\u2002${quality}/5`;
    });
    return [OFFERS_LEGEND, ...lines].join("\n");
  }
}
