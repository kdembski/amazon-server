import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { DealCheckOffer } from "@/modules/marketplaces/amazon/types/deal-check.types";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { ClaudeCliContent } from "@/shared/claude/types/claude-cli.types";

const NO_DATA = "brak danych";

// Allegro counts buyers in 30 days, Ceneo pieces in 90 days; Skąpiec has no count.
const RECENTLY_BOUGHT_DAYS: Record<string, number> = { Allegro: 30, Ceneo: 90 };

const DETAILS_LABELS: [keyof AmazonDetailsOutput, string][] = [
  ["brand", "Marka"],
  ["model", "Model"],
  ["quantity", "Liczba sztuk"],
  ["color", "Kolor"],
  ["size", "Rozmiar"],
  ["weight", "Waga"],
  ["capacity", "Pojemność"],
  ["gtin", "GTIN"],
  ["other", "Pozostałe"],
];

export class AmazonDealCheckPromptBuilder {
  getProductPrompt(ad: AmazonAdSelectDto, details: AmazonDetailsOutput | null) {
    const lines = details ? this.getDetailsLines(details) : [];

    return [
      `Tytuł: ${ad.name}`,
      `ASIN: ${ad.asin}`,
      `Kategoria: ${ad.category.name}`,
      "Szczegóły produktu z Amazona:",
      ...(lines.length ? lines : [NO_DATA]),
    ].join("\n");
  }

  // The scraper may leave out a field
  getDetailsLines(details: AmazonDetailsOutput) {
    return DETAILS_LABELS.flatMap(([key, label]) => {
      const value = key === "gtin" ? this.getGtin(details) : details[key];
      return value === undefined || value === null || value === "" ? [] : [`${label}: ${value}`];
    });
  }

  // Only images: the Amazon one, then each offer's under its number; offers without an image are left out
  getFilterContent(ad: AmazonAdSelectDto, offers: DealCheckOffer[]): ClaudeCliContent[] {
    return [
      ...this.getTagged("produkt", [], [ad.image]),
      ...offers.flatMap(({ image }, index) => {
        return image ? this.getTagged("oferta", [], [this.getThumbnail(image)], ` nr="${index + 1}"`) : [];
      }),
    ];
  }

  getValuationContent(ad: AmazonAdSelectDto, productPrompt: string, offers: DealCheckOffer[]): ClaudeCliContent[] {
    const tagged = offers.flatMap((offer, index) => {
      const { image, additionalImages = [] } = offer;
      const images = [image, ...additionalImages];
      return this.getTagged("oferta", this.getOfferLines(offer), images, ` nr="${index + 1}"`);
    });
    return [
      `Dzisiejsza data: ${new Date().toISOString().slice(0, 10)}`,
      ...this.getTagged("produkt", [productPrompt], [ad.image]),
      ...(tagged.length ? tagged : ["brak ofert"]),
    ];
  }

  // The first of the listed GTINs; a GTIN-14 with a leading zero is the EAN-13 the shops list
  private getGtin({ gtin }: AmazonDetailsOutput) {
    return gtin?.match(/\d+/)?.[0].replace(/^0(?=\d{13}$)/, "") ?? null;
  }

  // Each item in its own tag with its images inside, so the model does not take an image for the next item's
  private getTagged(tag: string, lines: string[], images: (string | undefined)[], attributes = ""): ClaudeCliContent[] {
    return [`<${tag}${attributes}>`, ...lines, ...images.flatMap((url) => (url ? [{ url }] : [])), `</${tag}>`];
  }

  // Image tokens grow with the area; Skąpiec has no smaller size
  private getThumbnail(url: string) {
    return url.replace(/(allegroimg\.com)\/s360\//, "$1/s128/").replace(/(ceneostatic\.pl\/.*\/)f-/, "$1t-");
  }

  private getOfferLines(offer: DealCheckOffer) {
    const { name, price, marketplace, site } = offer;
    const shop = marketplace ? [`Sklep: ${marketplace}`] : [];
    return [
      `Nazwa: ${name}`,
      `Cena: ${price} zł`,
      ...shop,
      `Serwis: ${site}`,
      ...this.getPopularityLines(offer),
      ...this.getParameterLines(offer),
    ];
  }

  private getPopularityLines({ site, rating, recentlyBought, offerCount }: DealCheckOffer) {
    const days = RECENTLY_BOUGHT_DAYS[site];
    return [
      ...(rating ? [`Ocena: ${rating.average}/5 (${rating.count} opinii)`] : []),
      ...(recentlyBought && days ? [`Kupione w ostatnich ${days} dniach: ${recentlyBought}`] : []),
      ...(offerCount ? [`Liczba ofert produktu: ${offerCount}`] : []),
    ];
  }

  private getParameterLines({ parameters }: DealCheckOffer) {
    if (!parameters?.length) return [];
    return ["Parametry:", ...parameters.map(({ name, values }) => `- ${name}: ${values.join(", ")}`)];
  }
}
