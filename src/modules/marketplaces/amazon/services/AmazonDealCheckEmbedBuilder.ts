import { APIEmbed, APIEmbedField } from "discord.js";
import { DealCheckAnswer, DealCheckVerdict } from "@/modules/marketplaces/amazon/types/deal-check";

const VERDICTS: Record<DealCheckVerdict, string> = {
  KUPUJ: "✅ KUPUJ",
  MOŻE: "❔ MOŻE",
  NIE: "❌ NIE",
};
// An en space and a thin space, about 0.7 em.
const GAP = "  ";
// Discord rejects a message whose embeds exceed 6000 characters.
const MAX_QUERY_LENGTH = 200;

const money = (value: number) => `${value.toFixed(2)} zł`;

export class AmazonDealCheckEmbedBuilder {
  build(alert: APIEmbed, answer: DealCheckAnswer): APIEmbed {
    return {
      ...alert,
      author: { name: VERDICTS[answer.verdict] },
      description: [alert.description, this.getSearchLinks(answer.listingQuery)].filter(Boolean).join(GAP),
      fields: [...(alert.fields ?? []), ...this.getSaleField(answer)],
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

  private getSaleField({ sale, price, estimate }: DealCheckAnswer) {
    const search = this.getRange(price);
    const guess = this.getRange(estimate);
    // The escaped asterisk marks the estimate.
    return this.getField("Wycena", sale === null ? null : money(sale), [search, guess && `${guess}\\*`]);
  }

  private getRange([min, max]: number[]) {
    if (min === undefined) return null;
    return max === undefined || max === min ? money(min) : `${min.toFixed(2)} – ${money(max)}`;
  }

  // "-#" renders the details as small grey subtext; Discord rejects a field with an empty value.
  private getField(name: string, value: string | null, details: (string | null)[]): APIEmbedField[] {
    const parts = details.filter(Boolean).join(", ");
    if (!value && !parts) return [];

    return [{ name: value ? `${name}: ${value}` : name, value: parts ? `-# ${parts}` : "​" }];
  }
}
