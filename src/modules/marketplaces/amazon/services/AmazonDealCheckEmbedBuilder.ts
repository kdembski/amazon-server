import { APIEmbed, APIEmbedField } from "discord.js";
import { DealCheckAnswer, DealCheckVerdict } from "@/modules/marketplaces/amazon/types/deal-check";

const VERDICTS: Record<DealCheckVerdict, string> = {
  KUPUJ: "✅ KUPUJ",
  MOŻE: "❔ MOŻE",
  NIE: "❌ NIE",
};
// shortcut: emojis of one Discord server, other servers need the external emoji permission; move to Setting when
// channels span servers.
const ALLEGRO_EMOJI = "<:allegro:1576896536724373504>";
const GOOGLE_EMOJI = "<:google:1576896483024834650>";
// An en space and a thin space, about 0.7 em.
const GAP = "  ";
// Discord rejects a message whose embeds exceed 6000 characters.
const MAX_QUERY_LENGTH = 200;

const money = (value: number) => `${value.toFixed(2)} zł`;
const percent = (value: number) => `${Math.round(value)}%`;

export class AmazonDealCheckEmbedBuilder {
  build(alert: APIEmbed, answer: DealCheckAnswer): APIEmbed {
    return {
      ...alert,
      author: { name: VERDICTS[answer.verdict] },
      description: [alert.description, this.getSearchLinks(answer.query)].filter(Boolean).join(GAP),
      fields: [...this.getSaleField(answer), ...this.getProfitField(answer), ...(alert.fields ?? [])],
    };
  }

  // encodeURIComponent leaves parentheses, which would end the markdown link early.
  private getSearchLinks(query: string) {
    const words = encodeURIComponent(query.trim().slice(0, MAX_QUERY_LENGTH))
      .replace(/%20/g, "+")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29");
    const allegro = `[${ALLEGRO_EMOJI} Allegro](https://allegro.pl/listing?string=${words}&order=p)`;
    return `${allegro}${GAP}[${GOOGLE_EMOJI} Google](https://www.google.com/search?q=${words})`;
  }

  private getSaleField({ sale, price, estimate }: DealCheckAnswer) {
    const search = this.getRange(price);
    const guess = this.getRange(estimate);
    // The escaped asterisk marks the estimate.
    return this.getField("Wycena", sale === null ? null : money(sale), [search, guess && `${guess}\\*`]);
  }

  // Without a profit the commission alone says nothing, so the field is left out.
  private getProfitField({ profit, roi, commission }: DealCheckAnswer) {
    if (profit === null || roi === null) return [];

    return this.getField("Zysk", `${profit >= 0 ? "+" : ""}${money(profit)}`, [
      `ROI: ${percent(roi)}`,
      `prowizja: ${percent(commission)}`,
    ]);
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
