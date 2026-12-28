import { afterEach, describe, expect, it, vi } from "vitest";
import { AmazonDealCheckPromptBuilder } from "@/modules/marketplaces/amazon/builders/AmazonDealCheckPromptBuilder";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { buildAd } from "@tests/support/factories";

const builder = new AmazonDealCheckPromptBuilder();
const ad = buildAd({ asin: "B000TEST01", name: "Mysz", image: "https://img/a" });
const details = {
  brand: "Logitech",
  model: null,
  quantity: 2,
  used: false,
  color: "",
  size: null,
  weight: null,
  capacity: "1 l",
  gtin: "00012345678905, 4006381333931",
  other: "",
} as AmazonDetailsOutput;
const offers = [
  { name: "a", price: 1, site: "Allegro", image: "https://a.allegroimg.com/s360/x" },
  { name: "b", price: 2, site: "Ceneo" },
  { name: "c", price: 3, site: "Ceneo", image: "https://ceneostatic.pl/p/f-y.jpg" },
];

describe("AmazonDealCheckPromptBuilder", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the filled details with the first GTIN, a GTIN-14 shortened to the EAN-13", () => {
    expect(builder.getDetailsLines(details)).toEqual([
      "Marka: Logitech",
      "Liczba sztuk: 2",
      "Pojemność: 1 l",
      "GTIN: 0012345678905",
    ]);
  });

  it("skips the fields the scraper left out", () => {
    const partial = { quantity: null, used: false, other: "x" } as AmazonDetailsOutput;

    expect(builder.getDetailsLines(partial)).toEqual(["Pozostałe: x"]);
  });

  it("lists the size and a UPC as given, without a line for the used condition", () => {
    expect(builder.getDetailsLines({ ...details, size: "M", used: true, gtin: "197737124694" })).toEqual([
      "Marka: Logitech",
      "Liczba sztuk: 2",
      "Rozmiar: M",
      "Pojemność: 1 l",
      "GTIN: 197737124694",
    ]);
  });

  it("builds the product prompt, with brak danych without details", () => {
    expect(builder.getProductPrompt(ad, null)).toBe(
      ["Tytuł: Mysz", "ASIN: B000TEST01", `Kategoria: ${ad.category.name}`, "Szczegóły produktu z Amazona:", "brak danych"].join("\n")
    );
  });

  it("puts the Amazon image and each offer thumbnail in its tag, skipping offers without an image", () => {
    expect(builder.getFilterContent(ad, offers)).toEqual([
      "<produkt>",
      { url: "https://img/a" },
      "</produkt>",
      '<oferta nr="1">',
      { url: "https://a.allegroimg.com/s128/x" },
      "</oferta>",
      '<oferta nr="3">',
      { url: "https://ceneostatic.pl/p/t-y.jpg" },
      "</oferta>",
    ]);
  });

  it("keeps full-size images in the valuation content", () => {
    expect(builder.getValuationContent(ad, "p", offers)).toEqual(
      expect.arrayContaining([{ url: offers[0].image }, { url: offers[2].image }])
    );
  });

  it("builds the valuation content with the date, the product and each offer's lines and images", () => {
    vi.useFakeTimers({ now: new Date("2026-12-21T10:00:00Z") });
    const offer = {
      name: "a",
      price: 10,
      site: "Ceneo",
      marketplace: "empik",
      image: "https://img/1",
      additionalImages: ["https://img/2", "https://img/3"],
      rating: { average: 4.5, count: 3 },
      recentlyBought: 4,
      offerCount: 2,
      parameters: [
        { name: "Liczba sztuk", values: ["2"] },
        { name: "Kolor", values: ["czarny", "biały"] },
      ],
    };

    expect(builder.getValuationContent(ad, "prompt", [offer])).toEqual([
      "Dzisiejsza data: 2026-12-21",
      "<produkt>",
      "prompt",
      { url: "https://img/a" },
      "</produkt>",
      '<oferta nr="1">',
      "Nazwa: a",
      "Cena: 10 zł",
      "Sklep: empik",
      "Serwis: Ceneo",
      "Ocena: 4.5/5 (3 opinii)",
      "Kupione w ostatnich 90 dniach: 4",
      "Liczba ofert produktu: 2",
      "Parametry:",
      "- Liczba sztuk: 2",
      "- Kolor: czarny, biały",
      { url: "https://img/1" },
      { url: "https://img/2" },
      { url: "https://img/3" },
      "</oferta>",
    ]);
  });

  it("sends brak ofert without offers and leaves out the count of a site without one", () => {
    vi.useFakeTimers({ now: new Date("2026-12-21T10:00:00Z") });
    const offer = { name: "a", price: 10, site: "Skąpiec", recentlyBought: 4 };

    expect(builder.getValuationContent({ ...ad, image: null } as never, "p", [])).toEqual([
      "Dzisiejsza data: 2026-12-21",
      "<produkt>",
      "p",
      "</produkt>",
      "brak ofert",
    ]);
    expect(builder.getValuationContent(ad, "p", [offer])).toEqual(expect.arrayContaining(["Serwis: Skąpiec"]));
    expect(builder.getValuationContent(ad, "p", [offer])).not.toContain("Kupione w ostatnich 90 dniach: 4");
  });
});
