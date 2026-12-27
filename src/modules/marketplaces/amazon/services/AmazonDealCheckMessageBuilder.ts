import _ from "lodash";
import { getScaledPrice } from "@/modules/marketplaces/amazon/helpers/deal-check-scaled-price";
import { EMOJIS, ICON_GAP, formatEmoji, getSiteIcon } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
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
    const scaled = (offer: DealCheckValuedOffer) => getScaledPrice(offer.price, offer.quantity, answer.quantity);
    const best = _.orderBy(analysis.offers, ["match", "quality", scaled], ["desc", "desc", "asc"]).slice(0, MAX_OFFERS);
    const offers = _.sortBy(best, scaled);
    for (let links = offers.length; ; links--) {
      const message = {
        header: `${VERDICT_ICONS[answer.verdict]}\u2002**${answer.verdict}**`,
        details: this.getDetails(ad, answer, analysis),
        countries,
        sections: [this.getValuation(answer), this.getOffers(offers, answer, links)].filter((section) => section !== null),
        query: answer.queries[0] ?? ad.name,
      };
      if (!links || this.adBuilder.getTextLength(ad, message) <= MAX_TEXT_LENGTH) return this.adBuilder.build(ad, message);
    }
  }

  private getDetails(ad: AmazonAdSelectDto, { quantity, unit }: DealCheckAnswer, { sources }: DealCheckAnalysis) {
    const { brand, model } = sources.details ?? {};
    return [ad.asin, brand, model, `${quantity} ${unit}`].filter((detail) => !!detail) as string[];
  }

  private getValuation({ sale, estimate: [min, max] }: DealCheckAnswer) {
    const estimate = max === undefined || max === min ? min !== undefined && money(min) : `${min.toFixed(2)} – ${money(max)}`;
    const lines = [sale !== null && `Wycena: **${money(sale)}**`, estimate && `Szacunek AI: ${estimate}`].filter(Boolean);
    return lines.length ? lines.join("\n") : null;
  }

  // The first `links` offers keep their links.
  private getOffers(offers: DealCheckValuedOffer[], { unit }: DealCheckAnswer, links: number) {
    if (!offers.length) return null;
    const lines = offers.map(({ site, price, url, quantity, match, quality }, i) => {
      const label = `${getSiteIcon(site) ?? site}${ICON_GAP}${money(price)}`;
      const priced = url && i < links ? `[${label}](${url})` : label;
      return `${priced}\u2002${quantity} ${unit}\u2002${match}/5\u2002${quality}/5`;
    });
    return [OFFERS_LEGEND, ...lines].join("\n");
  }
}
