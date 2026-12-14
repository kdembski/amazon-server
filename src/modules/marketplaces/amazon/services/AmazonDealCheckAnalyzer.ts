import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import {
  AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
  AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-product-prompt";
import {
  AMAZON_DEAL_CHECK_VALUATION_PROMPT,
  AMAZON_DEAL_CHECK_VALUATION_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-valuation-prompt";
import { AmazonProductPageParser } from "@/modules/marketplaces/amazon/services/AmazonProductPageParser";
import {
  DealCheckAnalysis,
  DealCheckProductOutput,
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { MarketResearchService } from "@/modules/market-research/services/MarketResearchService";
import { MarketOffer, MarketOffers } from "@/modules/market-research/types/market-offer";
import { ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { AmazonProductPageFetcher } from "@/modules/marketplaces/amazon/services/AmazonProductPageFetcher";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MAX_QUERIES = 3;
const MIN_REASONING_WORDS = 3;
const NO_DATA = "brak danych";

// Two `claude -p` stages: the product stage reads the Amazon product page and returns search queries, the server
// searches the price comparison sites with them, and the valuation stage prices the product from the offers found.
export class AmazonDealCheckAnalyzer {
  private claude;
  private fetcher;
  private pageParser;
  private marketResearch;
  private logger;

  constructor(
    claude = new ClaudeCliService(),
    fetcher = new AmazonProductPageFetcher(),
    pageParser = new AmazonProductPageParser(),
    marketResearch = new MarketResearchService(),
    logger = SystemLogService.getInstance()
  ) {
    this.claude = claude;
    this.fetcher = fetcher;
    this.pageParser = pageParser;
    this.marketResearch = marketResearch;
    this.logger = logger;
  }

  async getAnalysis(ad: AmazonAdSelectDto): Promise<DealCheckAnalysis | undefined> {
    const details = await this.getDetails(ad);
    const product = await this.claude.run(
      this.getProductPrompt(ad, details),
      AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
      AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
      ad.image || undefined
    );
    if (!this.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }
    const productOutput = product.output;

    const queries = [...new Set(productOutput.marketQueries.map((query) => query.trim()).filter(Boolean))];
    const offers = await this.marketResearch.getOffers(queries.slice(0, MAX_QUERIES));
    const valuationPrompt = this.getValuationPrompt(productOutput, offers);
    let valuation = await this.runValuation(valuationPrompt);
    if (!this.isValuationOutput(valuation.output)) {
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} retried the valuation stage`, {
        asin: ad.asin,
        answer: valuation.output,
      });
      valuation = await this.runValuation(valuationPrompt);
    }
    if (!this.isValuationOutput(valuation.output)) {
      this.logNoAnswer(ad, "valuation", valuation.output);
      return;
    }

    return {
      output: { ...productOutput, ...valuation.output },
      usage: { product: product.usage, valuation: valuation.usage },
      sources: { details, offers },
    };
  }

  private runValuation(prompt: string) {
    return this.claude.run(prompt, AMAZON_DEAL_CHECK_VALUATION_PROMPT, AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
  }

  // From the server only amazon.pl with a mobile user agent answers with the product page.
  private async getDetails(ad: AmazonAdSelectDto) {
    const url = `https://www.amazon.pl/dp/${ad.asin}`;
    try {
      const html = await this.fetcher.getHtml(url);
      return this.pageParser.getDetails(html);
    } catch (error) {
      this.logger.warn("AmazonDealCheckAnalyzer", "Fetching the Amazon product page failed", {
        asin: ad.asin,
        url,
        error,
      });
      return null;
    }
  }

  private isProductOutput(output: unknown): output is DealCheckProductOutput {
    const { listingQuery, attributes, marketQueries } = (output ?? {}) as Partial<DealCheckProductOutput>;
    return (
      typeof listingQuery === "string" && typeof attributes === "string" && this.isArrayOf(marketQueries, "string")
    );
  }

  private isValuationOutput(output: unknown): output is DealCheckValuationOutput {
    const { price, estimate, sale, reasoning } = (output ?? {}) as Partial<DealCheckValuationOutput>;
    return (
      this.isArrayOf(price, "number") &&
      this.isArrayOf(estimate, "number") &&
      (sale === null || typeof sale === "number") &&
      typeof reasoning === "string" &&
      this.isSentence(reasoning)
    );
  }

  // The valuation stage sometimes answers with a placeholder reasoning ("placeholder", "x", "Brak.") and a broken sale.
  private isSentence(text: string) {
    return text.trim().split(/\s+/).length >= MIN_REASONING_WORDS;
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

  private getProductPrompt(ad: AmazonAdSelectDto, details: string | null) {
    return [
      `Tytuł: ${ad.name}`,
      `ASIN: ${ad.asin}`,
      `Kategoria: ${ad.category.name}`,
      "Strona produktu Amazon:",
      details ?? NO_DATA,
    ].join("\n");
  }

  private getValuationPrompt(product: DealCheckProductOutput, { ceneo, skapiec }: MarketOffers) {
    return [
      `Parametry: ${product.attributes}`,
      "Oferty produktu:",
      "Ceneo:",
      ...this.getSiteLines(ceneo),
      "Skąpiec:",
      ...this.getSiteLines(skapiec),
    ].join("\n");
  }

  private getSiteLines(offers: MarketOffer[] | null) {
    if (!offers) return [NO_DATA];
    if (!offers.length) return ["brak wyników"];
    return offers.map(({ name, price, offers }) => `- ${name}: ${price} zł${offers ? ` (${offers} ofert)` : ""}`);
  }
}
