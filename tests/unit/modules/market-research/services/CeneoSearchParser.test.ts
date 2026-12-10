import { describe, expect, it } from "vitest";
import { CeneoSearchParser } from "@/modules/market-research/services/CeneoSearchParser";

const card = (price: string | null, name: string | null) => {
  const priceAttribute = price === null ? "" : ` data-productminprice="${price}"`;
  const nameElement = name === null ? "" : `<strong class="cat-prod-row__name"><a><span>${name}</span></a></strong>`;
  return `<div class=" cat-prod-row js_category-list-item"${priceAttribute}>${nameElement}</div>`;
};

describe("CeneoSearchParser", () => {
  const parser = new CeneoSearchParser();

  it("returns the name and min price of each card", () => {
    const html = card("347.06", "Logitech MX Master 3S &amp; Co") + card("299", " Logitech MX\n Master 3S ");

    expect(parser.getOffers(html)).toEqual([
      { name: "Logitech MX Master 3S & Co", price: 347.06 },
      { name: "Logitech MX Master 3S", price: 299 },
    ]);
  });

  it("skips cards without a price or name", () => {
    const html = card(null, "A") + card("10", null) + card("abc", "B") + card("20", "C");

    expect(parser.getOffers(html)).toEqual([{ name: "C", price: 20 }]);
  });

  it("keeps at most 10 offers", () => {
    const html = Array.from({ length: 12 }, (_, i) => card(String(i + 1), `P${i}`)).join("");

    expect(parser.getOffers(html)).toHaveLength(10);
  });

  it("recognises a page without product rows or the not-found box as a block page", () => {
    expect(parser.isBlocked(card("10", "A"))).toBe(false);
    expect(parser.isBlocked('<div class="not-found pt-1 pl-4">Brak wyników</div>')).toBe(false);
    expect(parser.isBlocked("<html><body>captcha</body></html>")).toBe(true);
  });

  it("returns [] for a page without cards", () => {
    expect(parser.getOffers("<html><body>Brak wyników</body></html>")).toEqual([]);
  });
});
