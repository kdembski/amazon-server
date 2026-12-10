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
  DealCheckPrice,
  DealCheckProductOutput,
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { MarketResearchService } from "@/modules/market-research/services/MarketResearchService";
import { MarketOffer, MarketOffers } from "@/modules/market-research/types/market-offer";
import { ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { BrowserFetcher, MOBILE_HEADERS } from "@/shared/http/BrowserFetcher";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MAX_QUERIES = 3;
const NO_DATA = "brak danych";

// Two `claude -p` stages: the product stage reads the Amazon product page and returns search queries, the server
// searches the price comparison sites with them, and the valuation stage prices the product from the offers found.
export class AmazonDealCheckAnalyzer {
  private claude;
  private fetcher;
  private pageParser;
  private marketResearch;
  private exchangeRates;
  private logger;

  constructor(
    claude = new ClaudeCliService(),
    fetcher = new BrowserFetcher(undefined, undefined, MOBILE_HEADERS),
    pageParser = new AmazonProductPageParser(),
    marketResearch = new MarketResearchService(),
    exchangeRates = new CurrencyExchangeRateService(),
    logger = SystemLogService.getInstance()
  ) {
    this.claude = claude;
    this.fetcher = fetcher;
    this.pageParser = pageParser;
    this.marketResearch = marketResearch;
    this.exchangeRates = exchangeRates;
    this.logger = logger;
  }

  async getAnalysis(ad: AmazonAdSelectDto, prices: DealCheckPrice[]): Promise<DealCheckAnalysis | undefined> {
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

    const queries = [...new Set(productOutput.queries.map((query) => query.trim()).filter(Boolean))];
    const [offers, similar] = await Promise.all([
      this.marketResearch.getOffers(queries.slice(0, MAX_QUERIES)),
      this.marketResearch.getOffers([productOutput.similarQuery.trim()].filter(Boolean)),
    ]);
    const valuation = await this.claude.run(
      this.getValuationPrompt(productOutput, await this.getPriceLines(prices), offers, similar),
      AMAZON_DEAL_CHECK_VALUATION_PROMPT,
      AMAZON_DEAL_CHECK_VALUATION_SCHEMA
    );
    if (typeof valuation.output !== "object" || valuation.output === null || !("sale" in valuation.output)) {
      this.logNoAnswer(ad, "valuation", valuation.output);
      return;
    }

    return {
      output: { ...productOutput, ...(valuation.output as DealCheckValuationOutput) },
      usage: { product: product.usage, valuation: valuation.usage },
      sources: { details, offers, similar },
    };
  }

  // From the server only amazon.pl with a mobile user agent answers with the product page; the rest answer with a captcha.
  private async getDetails(ad: AmazonAdSelectDto) {
    const url = `https://www.amazon.pl/dp/${ad.asin}`;
    try {
      const html = await this.fetcher.getHtml(url, (page) => !this.pageParser.isProductPage(page));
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
    const { queries, similarQuery } = (output ?? {}) as Partial<DealCheckProductOutput>;
    return (
      Array.isArray(queries) && queries.every((query) => typeof query === "string") && typeof similarQuery === "string"
    );
  }

  private logNoAnswer(ad: AmazonAdSelectDto, stage: string, output: unknown) {
    this.logger.error("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} returned no answer`, {
      asin: ad.asin,
      stage,
      answer: output,
    });
  }

  // The cost is the cheapest price in PLN, so foreign prices get their PLN value from the stored rates.
  private async getPriceLines(prices: DealCheckPrice[]) {
    const rates = await this.exchangeRates.getPlnRates();
    return prices.map(({ country, value, currency }) => {
      const line = `${country}: ${value} ${currency}`;
      if (currency === "PLN") return line;
      const rate = rates.find(({ source }) => source.code === currency);
      return `${line} (${rate ? `${(Number(value) * Number(rate.value)).toFixed(2)} zł` : "brak kursu"})`;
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

  private getValuationPrompt(
    product: DealCheckProductOutput,
    priceLines: string[],
    offers: MarketOffers,
    similar: MarketOffers
  ) {
    return [
      `Parametry: ${product.attributes}`,
      "Ceny:",
      ...priceLines,
      "Oferty produktu:",
      ...this.getOfferLines(offers),
      "Oferty podobnych:",
      ...this.getOfferLines(similar),
    ].join("\n");
  }

  private getOfferLines({ ceneo, skapiec }: MarketOffers) {
    return [
      "Ceneo:",
      ...this.getSiteLines(ceneo),
      "Skąpiec:",
      ...this.getSiteLines(skapiec),
    ];
  }

  private getSiteLines(offers: MarketOffer[] | null) {
    if (!offers) return [NO_DATA];
    if (!offers.length) return ["brak wyników"];
    return offers.map(({ name, price, offers }) => `- ${name}: ${price} zł${offers ? ` (${offers} ofert)` : ""}`);
  }
}
