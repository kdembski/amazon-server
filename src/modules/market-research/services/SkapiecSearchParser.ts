import { parse } from "node-html-parser";
import { MAX_OFFERS } from "@/modules/market-research/services/CeneoSearchParser";
import { MarketOffer } from "@/modules/market-research/types/market-offer";

interface JsonLdNode {
  "@type"?: string;
  name?: string;
  offers?: { lowPrice?: number; offerCount?: number; priceCurrency?: string };
}

// Skąpiec lists its search results as JSON-LD products with an AggregateOffer each, nested in the page's item list.
export class SkapiecSearchParser {
  getOffers(html: string): MarketOffer[] {
    const offers: MarketOffer[] = [];
    for (const script of parse(html).querySelectorAll('script[type="application/ld+json"]')) {
      for (const node of this.getProducts(script.text)) {
        const offer = this.getOffer(node);
        if (offer) offers.push(offer);
      }
    }
    return offers.slice(0, MAX_OFFERS);
  }

  private getProducts(json: string) {
    const products: JsonLdNode[] = [];
    const collect = (value: unknown) => {
      if (typeof value !== "object" || value === null) return;
      if ((value as JsonLdNode)["@type"] === "Product") products.push(value as JsonLdNode);
      else Object.values(value).forEach(collect);
    };
    try {
      collect(JSON.parse(json));
    } catch {
      // A broken block is skipped.
    }
    return products;
  }

  private getOffer({ name, offers }: JsonLdNode): MarketOffer | undefined {
    if (!name || offers?.priceCurrency !== "PLN" || typeof offers.lowPrice !== "number") return;
    const offer: MarketOffer = { name: parse(name).text, price: offers.lowPrice };
    if (offers.offerCount !== undefined) offer.offers = offers.offerCount;
    return offer;
  }
}
