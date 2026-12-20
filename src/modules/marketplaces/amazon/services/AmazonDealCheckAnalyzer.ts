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
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output";

import { ClaudeCliContent, ClaudeCliImage, ClaudeCliRun, ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MIN_REASONING_WORDS = 3;
const NO_DATA = "brak danych";
const MAX_VALUATION_OFFERS = 5;
const MAX_QUERIES = 2;

const SITES: [Site, string][] = [
  ["ceneo", "Ceneo"],
  ["skapiec", "Skąpiec"],
  ["allegro", "Allegro"],
];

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
// scrapers search Ceneo, Skąpiec and Allegro with each, the filter stage keeps the offers whose name and image
// fit, and the valuation stage checks the cheapest of them, gives their quantities and estimates the price.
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
      "haiku",
      "low"
    );
    if (!this.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }

    const queries = _.uniq(product.output.queries.map((query) => query.trim()).filter(Boolean)).slice(0, MAX_QUERIES);
    const offers = await this.getOffers(queries);
    const filter = offers.length ? await this.runFilter(ad, details, offers) : undefined;
    if (filter && !this.isNumbersOutput(filter.output)) {
      this.logNoAnswer(ad, "filter", filter.output);
      return;
    }
    const matching = filter ? this.pick(offers, (filter.output as DealCheckFilterOutput).offers) : [];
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
      offers: _.uniqBy(kept, "offer").flatMap(({ offer, quantity }) => {
        const found = candidates[offer - 1];
        return found ? [{ ...found, quantity }] : [];
      }),
      usage: { product: product.usage, ...(filter && { filter: filter.usage }), valuation: valuation.usage },
      sources: { details, offers },
    };
  }

  private runFilter(ad: AmazonAdSelectDto, details: AmazonDetailsOutput | null, offers: DealCheckOffer[]) {
    return this.runWithImages(ad, "filter", this.getFilterContent(ad, details, offers), (content) => {
      return this.claude.run(
        content,
        AMAZON_DEAL_CHECK_FILTER_PROMPT,
        AMAZON_DEAL_CHECK_FILTER_SCHEMA,
        "haiku",
        "low",
        false
      );
    });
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

  // The offers under the given 1-based numbers, each once; numbers out of range are skipped
  private pick(offers: DealCheckOffer[], numbers: number[]) {
    return _.uniq(numbers).flatMap((number) => offers[number - 1] ?? []);
  }

  // null when the request failed or the product page was missing
  private async getDetails(ad: AmazonAdSelectDto) {
    const output = await this.queue.request<AmazonDetailsOutput>("amazon", "details", { asin: ad.asin, tld: "pl" });
    return output && this.getDetailsLines(output).length ? output : null;
  }

  private getDetailsLines(details: AmazonDetailsOutput) {
    return DETAILS_LABELS.flatMap(([key, label]) => {
      const value = details[key];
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
    const { offers, quantity, estimate, reasoning } = (output ?? {}) as Partial<DealCheckValuationOutput>;
    return (
      Array.isArray(offers) &&
      offers.every((item) => Number.isInteger(item?.offer) && this.isQuantity(item.quantity)) &&
      this.isQuantity(quantity) &&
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
      ...(details ? [...this.getDetailsLines(details), `Stan: ${details.used ? "używany" : "nowy"}`] : [NO_DATA]),
    ].join("\n");
  }

  // Each image right after the text it shows: the product's after its attributes, an offer's after its name
  private getFilterContent(
    ad: AmazonAdSelectDto,
    details: AmazonDetailsOutput | null,
    offers: DealCheckOffer[]
  ): ClaudeCliContent[] {
    return [
      `Nazwa: ${ad.name}`,
      "Atrybuty:",
      ...(details ? this.getDetailsLines(details) : [NO_DATA]),
      ...this.getImage(ad.image),
      "Oferty:",
      ...offers.flatMap(({ name, image }, index) => [`${index + 1}. ${name}`, ...this.getImage(this.getThumbnail(image))]),
    ];
  }

  private getValuationContent(ad: AmazonAdSelectDto, productPrompt: string, offers: DealCheckOffer[]): ClaudeCliContent[] {
    const lines = offers.flatMap(({ name, price, marketplace, site, image }, index) => {
      const notes = [marketplace, site].filter(Boolean).join(", ");
      return [`${index + 1}. ${name}: ${price} zł (${notes})`, ...this.getImage(image)];
    });
    return [productPrompt, ...this.getImage(ad.image), "Oferty produktu:", ...(lines.length ? lines : ["brak ofert"])];
  }
}
