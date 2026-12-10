import { parse } from "node-html-parser";
import { MarketOffer } from "@/modules/market-research/types/market-offer";

export const MAX_OFFERS = 10;

export class CeneoSearchParser {
  getOffers(html: string): MarketOffer[] {
    const offers: MarketOffer[] = [];
    for (const card of parse(html).querySelectorAll("div.cat-prod-row[data-productminprice]")) {
      const price = Number(card.getAttribute("data-productminprice"));
      const name = card.querySelector(".cat-prod-row__name")?.text.replace(/\s+/g, " ").trim();
      if (name && Number.isFinite(price)) offers.push({ name, price });
    }
    return offers.slice(0, MAX_OFFERS);
  }

  // A search page has product rows or, without results, the not-found box; any other page is a block page.
  isBlocked(html: string) {
    return !/cat-prod-row|class="not-found/.test(html);
  }
}
