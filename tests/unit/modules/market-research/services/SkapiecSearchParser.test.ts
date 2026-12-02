import { describe, expect, it } from "vitest";
import { SkapiecSearchParser } from "@/modules/market-research/services/SkapiecSearchParser";

const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const product = (name: string, lowPrice: number, priceCurrency = "PLN", offerCount?: number) => ({
  "@type": "Product",
  name,
  offers: { "@type": "AggregateOffer", lowPrice, highPrice: lowPrice, offerCount, priceCurrency },
});

describe("SkapiecSearchParser", () => {
  const parser = new SkapiecSearchParser();

  it("returns products from a JSON-LD graph", () => {
    const html = jsonLd({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "ItemList" },
        product("Logitech MX Master 3S Grafitowy 910-007501", 299, "PLN", 16),
      ],
    });

    expect(parser.getOffers(html)).toEqual([
      { name: "Logitech MX Master 3S Grafitowy 910-007501", price: 299, offers: 16 },
    ]);
  });

  it("returns products nested in the item list of the page", () => {
    const html = jsonLd({
      "@type": "SearchResultsPage",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: [{ "@type": "ListItem", position: "1", item: product("Nested", 299, "PLN", 16) }],
      },
    });

    expect(parser.getOffers(html)).toEqual([{ name: "Nested", price: 299, offers: 16 }]);
  });

  it("reads single objects and arrays and decodes names", () => {
    const html = jsonLd(product("A &amp; B", 10)) + jsonLd([product("C", 20.5)]);

    expect(parser.getOffers(html)).toEqual([
      { name: "A & B", price: 10 },
      { name: "C", price: 20.5 },
    ]);
  });

  it("skips non-PLN offers, products without offers and invalid JSON", () => {
    const html =
      '<script type="application/ld+json">{bad</script>' +
      jsonLd([product("EUR", 10, "EUR"), { "@type": "Product", name: "No offers" }, product("OK", 30)]);

    expect(parser.getOffers(html)).toEqual([{ name: "OK", price: 30 }]);
  });

  it("keeps at most 10 offers", () => {
    const html = jsonLd(Array.from({ length: 12 }, (_, i) => product(`P${i}`, i + 1)));

    expect(parser.getOffers(html)).toHaveLength(10);
  });

  it("returns [] without JSON-LD", () => {
    expect(parser.getOffers("<html></html>")).toEqual([]);
  });
});
