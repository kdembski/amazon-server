import { APIEmbed, APIEmbedField } from "discord.js";
import _ from "lodash";
import { DealCheckAnswer, DealCheckOffer, DealCheckVerdict } from "@/modules/marketplaces/amazon/types/deal-check";

const VERDICTS: Record<DealCheckVerdict, string> = {
  KUPUJ: "✅ KUPUJ",
  MOŻE: "❔ MOŻE",
  NIE: "❌ NIE",
};
// An en space and a thin space, about 0.7 em.
const GAP = "  ";
// Discord rejects a message whose embeds exceed 6000 characters.
const MAX_QUERY_LENGTH = 200;
const MAX_LINKS_LENGTH = 3500;
const MAX_FIELD_LENGTH = 1024;
const MAX_LINK_LENGTH = 1000;
// A zero-width space: Discord rejects a field with an empty name or value.
const EMPTY = "\u200b";

const money = (value: number) => `${value.toFixed(2)} zł`;

export class AmazonDealCheckEmbedBuilder {
  // offers: the offers the valuation priced from; the search links use the first query, without one the alert's title
  build(alert: APIEmbed, answer: DealCheckAnswer, offers: DealCheckOffer[]): APIEmbed {
    const query = answer.queries[0] ?? alert.title;
    return {
      ...alert,
      author: { name: VERDICTS[answer.verdict] },
      description: [alert.description, query && this.getSearchLinks(query)].filter(Boolean).join(GAP),
      fields: [...(alert.fields ?? []), ...this.getSaleFields(answer, offers)],
    };
  }

  // encodeURIComponent leaves parentheses, which would end the markdown link early.
  private getSearchLinks(query: string) {
    const words = encodeURIComponent(query.trim().slice(0, MAX_QUERY_LENGTH))
      .replace(/%20/g, "+")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29");
    const allegro = `[Allegro](https://allegro.pl/listing?string=${words}&order=p)`;
    return `[Google](https://www.google.com/search?q=${words})${GAP}${allegro}`;
  }

  private getSaleFields({ sale, estimate }: DealCheckAnswer, offers: DealCheckOffer[]): APIEmbedField[] {
    const guess = this.getRange(estimate);
    // The escaped asterisk marks the estimate.
    const parts = [...this.getOfferLinks(offers), ...(guess ? [`${guess}\\*`] : [])];
    if (sale === null && !parts.length) return [];

    const name = sale === null ? "Wycena" : `Wycena: ${money(sale)}`;
    const [first = EMPTY, ...others] = this.getLines(parts);
    return [{ name, value: first }, ...others.map((value) => ({ name: EMPTY, value }))];
  }

  // Cheapest first; past the length limit the price stays without its link.
  private getOfferLinks(offers: DealCheckOffer[]) {
    let length = 0;
    return _.sortBy(offers, "price").map(({ price, url }) => {
      const label = money(price);
      const link = `[${label}](${url})`;
      if (!url || link.length > MAX_LINK_LENGTH || length + link.length > MAX_LINKS_LENGTH) return label;

      length += link.length;
      return link;
    });
  }

  // A Ceneo link alone takes about 700 characters, so the parts are split into values that fit a field.
  // "-#" renders them as small grey subtext.
  private getLines(parts: string[]) {
    const lines: string[] = [];
    for (const part of parts) {
      const last = lines.at(-1);
      if (last && last.length + part.length + 3 <= MAX_FIELD_LENGTH) {
        lines[lines.length - 1] = `${last}, ${part}`;
        continue;
      }
      if (last) lines[lines.length - 1] = `${last},`;
      lines.push(`-# ${part}`);
    }
    return lines;
  }

  private getRange([min, max]: number[]) {
    if (min === undefined) return null;
    return max === undefined || max === min ? money(min) : `${min.toFixed(2)} – ${money(max)}`;
  }
}
