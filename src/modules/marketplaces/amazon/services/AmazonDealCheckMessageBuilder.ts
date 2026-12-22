import _ from "lodash";
import { EMOJIS, ICON_GAP, formatEmoji, getSiteIcon } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckValuedOffer,
  DealCheckVerdict,
} from "@/modules/marketplaces/amazon/types/deal-check";

// NIE is never posted.
const VERDICT_ICONS: Record<DealCheckVerdict, string> = {
  KUPUJ: formatEmoji(EMOJIS.check),
  MOŻE: formatEmoji(EMOJIS.question),
  NIE: "❌",
};
const MAX_OFFERS = 3;
const PREFERRED_SITES = ["allegro", "ceneo", "skąpiec"];
// Discord rejects a message whose texts exceed 4000 characters.
const MAX_TEXT_LENGTH = 4000;
const OFFERS_LEGEND = "-# Serwis / Cena / Ilość / Zgodność / Wiarygodność";

const money = (value: number) => `${value.toFixed(2)} PLN`;

// The ad message of a deal check: verdict, product details, valuation and the offers it priced from.
export class AmazonDealCheckMessageBuilder {
  private adBuilder;

  constructor(adBuilder = new AmazonAdMessageBuilder()) {
    this.adBuilder = adBuilder;
  }

  // A Ceneo link alone takes about 700 characters, so the most expensive offers lose their links until the texts fit.
  build(ad: AmazonAdSelectDto, countries: string[], answer: DealCheckAnswer, analysis: DealCheckAnalysis) {
    const offers = this.getShownOffers(analysis.offers);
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

  // The cheapest offer of each preferred site, then the cheapest others, cheapest first.
  private getShownOffers(offers: DealCheckValuedOffer[]) {
    const sorted = _.sortBy(offers, "price");
    const preferred = PREFERRED_SITES.map((site) => sorted.find((offer) => offer.site.toLowerCase() === site))
      .filter((offer) => offer !== undefined);
    const others = sorted.filter((offer) => !preferred.includes(offer));
    return _.sortBy([...preferred, ...others].slice(0, MAX_OFFERS), "price");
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
    const lines = offers.map(({ site, price, url, quantity, match, credibility }, i) => {
      const label = `${getSiteIcon(site) ?? site}${ICON_GAP}${money(price)}`;
      const priced = url && i < links ? `[${label}](${url})` : label;
      return `${priced}\u2002${quantity} ${unit}\u2002${match}/5\u2002${credibility}/5`;
    });
    return [OFFERS_LEGEND, ...lines].join("\n");
  }
}
