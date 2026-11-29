import { APIEmbed, APIEmbedField } from "discord.js";
import { DealCheckAnswer, DealCheckVerdict } from "@/modules/marketplaces/amazon/types/deal-check";

// A hair space after the space widens the gap between the icon and the verdict.
const VERDICTS: Record<DealCheckVerdict, string> = {
  KUPUJ: "### ✅  KUPUJ",
  MOŻE: "### ❔ MOŻE",
  NIE: "### ❌  NIE",
};
// Discord rejects a message whose embeds exceed 6000 characters.
const MAX_LINES_LENGTH = 700;

const money = (value: number) => `${value.toFixed(2)} zł`;
const percent = (value: number) => `${Math.round(value)}%`;

export class AmazonDealCheckEmbedBuilder {
  build(answer: DealCheckAnswer): APIEmbed {
    const lines = [answer.attributes.trim(), `-# ${this.getSearchLinks(answer.query)}`];
    const details = lines.filter(Boolean).join("\n").slice(0, MAX_LINES_LENGTH);
    return {
      description: `${VERDICTS[answer.verdict]}\n${details}`,
      fields: [...this.getSaleField(answer), ...this.getProfitField(answer)],
    };
  }

  // encodeURIComponent leaves parentheses, which would end the markdown link early.
  private getSearchLinks(query: string) {
    const words = encodeURIComponent(query.trim()).replace(/%20/g, "+").replace(/\(/g, "%28").replace(/\)/g, "%29");
    const allegro = `[Allegro](https://allegro.pl/listing?string=${words}&order=p)`;
    return `${allegro} · [Google](https://www.google.com/search?q=${words})`;
  }

  private getSaleField({ sale, price, estimate }: DealCheckAnswer) {
    const search = this.getRange(price);
    const guess = this.getRange(estimate);
    // The escaped asterisk marks the estimate.
    return this.getField("Wycena", sale === null ? null : money(sale), [search, guess && `${guess}\\*`]);
  }

  // Without a profit the commission and shipping alone say nothing, so the field is left out.
  private getProfitField({ profit, roi, commission, shipping }: DealCheckAnswer) {
    if (profit === null || roi === null) return [];

    return this.getField("Zysk", `${profit >= 0 ? "+" : ""}${money(profit)}`, [
      `ROI: ${percent(roi)}`,
      `prowizja: ${percent(commission)}`,
      `wysyłka: ${money(shipping)}`,
    ]);
  }

  private getRange([min, max]: number[]) {
    if (min === undefined) return null;
    return max === undefined || max === min ? money(min) : `${min.toFixed(2)} – ${money(max)}`;
  }

  // "-#" renders the details as small grey subtext under the bold value.
  private getField(name: string, value: string | null, details: (string | null)[]): APIEmbedField[] {
    const parts = details.filter(Boolean).join(", ");
    const lines = [value && `**${value}**`, parts && `-# ${parts}`].filter(Boolean);
    return lines.length ? [{ name, value: lines.join("\n"), inline: true }] : [];
  }
}
