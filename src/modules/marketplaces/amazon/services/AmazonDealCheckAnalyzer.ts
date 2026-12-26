import { Site } from "@prisma/client";
import _ from "lodash";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import {
  AMAZON_DEAL_CHECK_FILTER_PROMPT,
  AMAZON_DEAL_CHECK_FILTER_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-filter-prompt";
import {
  AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
  AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-product-prompt";
import {
  AMAZON_DEAL_CHECK_VALUATION_PROMPT,
  AMAZON_DEAL_CHECK_VALUATION_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-valuation-prompt";
import {
  DealCheckAnalysis,
  DealCheckFilterOutput,
  DealCheckOffer,
  DealCheckProductOutput,
  DealCheckUnit,
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output";

import { ClaudeCliContent, ClaudeCliImage, ClaudeCliRun, ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MIN_REASONING_WORDS = 3;
const NO_DATA = "brak danych";
const MAX_VALUATION_OFFERS = 10;
const MAX_QUERIES = 2;
const UNITS: DealCheckUnit[] = ["szt.", "g", "ml"];

const SITES: [Site, string][] = [
  ["ceneo", "Ceneo"],
  ["skapiec", "Skąpiec"],
  ["allegro", "Allegro"],
];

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

// Three `claude -p` stages: the product stage reads the Amazon product details and returns up to two search queries, the
// scrapers search Ceneo, Skąpiec and Allegro with each, the filter stage keeps the offers whose
// image is similar to the Amazon one, and the valuation stage checks the cheapest of them, gives their quantities and estimates the price.
// Pages come from the scrapers' on-demand processes through OnDemandQueue.
export class AmazonDealCheckAnalyzer {
  private claude;
  private queue;
  private logger;

  constructor(
    claude = new ClaudeCliService(),
    queue = OnDemandQueue.getInstance(),
    logger = SystemLogService.getInstance()
  ) {
    this.claude = claude;
    this.queue = queue;
    this.logger = logger;
  }

  async getAnalysis(ad: AmazonAdSelectDto): Promise<DealCheckAnalysis | undefined> {
    const details = await this.getDetails(ad);
    const productPrompt = this.getProductPrompt(ad, details);
    const product = await this.claude.run(
      productPrompt,
      AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
      AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
      "sonnet",
      "low"
    );
    if (!this.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }

    const queries = _.uniq(product.output.queries.map((query) => query.trim()).filter(Boolean)).slice(0, MAX_QUERIES);
    const offers = await this.getOffers(queries);
    const filter = ad.image && offers.some(({ image }) => image) ? await this.runFilter(ad, offers) : undefined;
    if (filter && !this.isNumbersOutput(filter.output)) {
      this.logNoAnswer(ad, "filter", filter.output);
      return;
    }
    const filtered = filter ? (filter.output as DealCheckFilterOutput).offers : null;
    const matching = filtered ? this.getKept(offers, filtered) : offers;
    const candidates = _.sortBy(matching, "price").slice(0, MAX_VALUATION_OFFERS);

    const valuationContent = this.getValuationContent(ad, productPrompt, candidates);
    const runValuation = () => {
      return this.runWithImages(ad, "valuation", valuationContent, (content) => {
        return this.claude.run(content, AMAZON_DEAL_CHECK_VALUATION_PROMPT, AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
      });
    };
    let valuation = await runValuation();
    if (!this.isValuationOutput(valuation.output)) {
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} retried the valuation stage`, {
        asin: ad.asin,
        answer: valuation.output,
      });
      valuation = await runValuation();
    }
    if (!this.isValuationOutput(valuation.output)) {
      this.logNoAnswer(ad, "valuation", valuation.output);
      return;
    }
    const { offers: kept, ...valuationOutput } = valuation.output;

    return {
      output: { queries, ...valuationOutput },
      offers: _.uniqBy(kept, "offer").flatMap(({ offer, quantity, match, quality }) => {
        const found = candidates[offer - 1];
        return found ? [{ ...found, quantity, match: this.toRating(match), quality: this.toRating(quality) }] : [];
      }),
      usage: { product: product.usage, ...(filter && { filter: filter.usage }), valuation: valuation.usage },
      sources: { details, offers, filtered, candidates: candidates.map((offer) => offers.indexOf(offer) + 1) },
    };
  }

  // Without images the filter has nothing to compare, so a failed call keeps every offer
  private async runFilter(ad: AmazonAdSelectDto, offers: DealCheckOffer[]) {
    try {
      return await this.claude.run(
        this.getFilterContent(ad, offers),
        AMAZON_DEAL_CHECK_FILTER_PROMPT,
        AMAZON_DEAL_CHECK_FILTER_SCHEMA,
        "haiku",
        "low",
        false
      );
    } catch (error) {
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} skipped the filter stage`, {
        asin: ad.asin,
        error,
      });
      return undefined;
    }
  }

  // An image the API cannot fetch fails the whole call, so it is repeated without images
  private async runWithImages(
    ad: AmazonAdSelectDto,
    stage: string,
    content: ClaudeCliContent[],
    run: (content: ClaudeCliContent[]) => Promise<ClaudeCliRun>
  ) {
    try {
      return await run(content);
    } catch (error) {
      const texts = content.filter((part) => typeof part === "string");
      if (texts.length === content.length) throw error;
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} ran the ${stage} stage without images`, {
        asin: ad.asin,
        error,
      });
      return run(texts);
    }
  }

  private getImage(url?: string): ClaudeCliImage[] {
    return url ? [{ url }] : [];
  }

  // Image tokens grow with the area; Skąpiec has no smaller size
  private getThumbnail(url?: string) {
    return url?.replace(/(allegroimg\.com)\/s360\//, "$1/s128/").replace(/(ceneostatic\.pl\/.*\/)f-/, "$1t-");
  }

  // The offers under the given 1-based numbers and the offers without an image, which the filter did not see
  private getKept(offers: DealCheckOffer[], numbers: number[]) {
    return offers.filter(({ image }, index) => !image || numbers.includes(index + 1));
  }

  // null when the request failed or the product page was missing
  private async getDetails(ad: AmazonAdSelectDto) {
    const output = await this.queue.request<AmazonDetailsOutput>("amazon", "details", { asin: ad.asin, tld: "pl" });
    return output && this.getDetailsLines(output).length ? output : null;
  }

  // The first of the listed GTINs; a GTIN-14 with a leading zero is the EAN-13 the shops list
  private getGtin({ gtin }: AmazonDetailsOutput) {
    return gtin?.match(/\d+/)?.[0].replace(/^0(?=\d{13}$)/, "") ?? null;
  }

  private getDetailsLines(details: AmazonDetailsOutput) {
    return DETAILS_LABELS.flatMap(([key, label]) => {
      const value = key === "gtin" ? this.getGtin(details) : details[key];
      return value === null || value === "" ? [] : [`${label}: ${value}`];
    });
  }

  // Every query on every site in parallel; a request that failed adds nothing, an offer both queries found comes once
  private async getOffers(queries: string[]): Promise<DealCheckOffer[]> {
    const searches = queries.flatMap((query) => SITES.map(([site, label]) => ({ query, site, label })));
    const outputs = await Promise.all(
      searches.map(({ query, site }) => this.queue.request<SearchOutput>(site, "search", { query }))
    );
    const offers = outputs.flatMap((output, index) => {
      return (output?.offers ?? []).map((offer) => ({ ...offer, site: searches[index].label }));
    });
    return _.uniqBy(offers, ({ site, name, price, url }) => [site, name, price, url].join("\n"));
  }

  private isProductOutput(output: unknown): output is DealCheckProductOutput {
    const { queries } = (output ?? {}) as Partial<DealCheckProductOutput>;
    return this.isArrayOf(queries, "string");
  }

  private isNumbersOutput(output: unknown): output is DealCheckFilterOutput {
    const { offers } = (output ?? {}) as Partial<DealCheckFilterOutput>;
    return Array.isArray(offers) && offers.every((item) => Number.isInteger(item));
  }

  private isValuationOutput(output: unknown): output is DealCheckValuationOutput {
    const { offers, quantity, unit, estimate, reasoning } = (output ?? {}) as Partial<DealCheckValuationOutput>;
    return (
      Array.isArray(offers) &&
      offers.every((item) => {
        return (
          Number.isInteger(item?.offer) &&
          this.isQuantity(item.quantity) &&
          this.isRating(item.match) &&
          this.isRating(item.quality)
        );
      }) &&
      this.isQuantity(quantity) &&
      UNITS.includes(unit as DealCheckUnit) &&
      this.isArrayOf(estimate, "number") &&
      typeof reasoning === "string" &&
      this.isSentence(reasoning)
    );
  }

  // The valuation stage sometimes answers with a placeholder reasoning ("placeholder", "x", "Brak.").
  private isSentence(text: string) {
    return text.trim().split(/\s+/).length >= MIN_REASONING_WORDS;
  }

  // Prices are divided by it
  private isQuantity(value: unknown) {
    return typeof value === "number" && value > 0;
  }

  private isRating(value: unknown) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
  }

  // A percentage as a rating from 0 to 5 rounded to halves
  private toRating(percent: number) {
    return Math.round(percent / 10) / 2;
  }

  private isArrayOf(value: unknown, type: "string" | "number") {
    return Array.isArray(value) && value.every((item) => typeof item === type);
  }

  private logNoAnswer(ad: AmazonAdSelectDto, stage: string, output: unknown) {
    this.logger.error("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} returned no answer`, {
      asin: ad.asin,
      stage,
      answer: output,
    });
  }

  private getProductPrompt(ad: AmazonAdSelectDto, details: AmazonDetailsOutput | null) {
    return [
      `Tytuł: ${ad.name}`,
      `ASIN: ${ad.asin}`,
      `Kategoria: ${ad.category.name}`,
      "Szczegóły produktu z Amazona:",
      ...(details ? this.getDetailsLines(details) : [NO_DATA]),
    ].join("\n");
  }

  // Each item in its own tag with its images inside, so the model does not take an image for the next item's
  private getTagged(tag: string, lines: string[], images: (string | undefined)[], attributes = ""): ClaudeCliContent[] {
    return [`<${tag}${attributes}>`, ...lines, ...images.flatMap((url) => this.getImage(url)), `</${tag}>`];
  }

  // Only images: the Amazon one, then each offer's under its number; offers without an image are left out
  private getFilterContent(ad: AmazonAdSelectDto, offers: DealCheckOffer[]): ClaudeCliContent[] {
    return [
      ...this.getTagged("produkt", [], [ad.image]),
      ...offers.flatMap(({ image }, index) => {
        return image ? this.getTagged("oferta", [], [this.getThumbnail(image)], ` nr="${index + 1}"`) : [];
      }),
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

  private getValuationContent(ad: AmazonAdSelectDto, productPrompt: string, offers: DealCheckOffer[]): ClaudeCliContent[] {
    const tagged = offers.flatMap((offer, index) => {
      const { name, price, marketplace, site, image, additionalImages = [] } = offer;
      const shop = marketplace ? [`Sklep: ${marketplace}`] : [];
      const lines = [
        `Nazwa: ${name}`,
        `Cena: ${price} zł`,
        ...shop,
        `Serwis: ${site}`,
        ...this.getPopularityLines(offer),
        ...this.getParameterLines(offer),
      ];
      return this.getTagged("oferta", lines, [image, ...additionalImages], ` nr="${index + 1}"`);
    });
    return [
      `Dzisiejsza data: ${new Date().toISOString().slice(0, 10)}`,
      ...this.getTagged("produkt", [productPrompt], [ad.image]),
      ...(tagged.length ? tagged : ["brak ofert"]),
    ];
  }
}
