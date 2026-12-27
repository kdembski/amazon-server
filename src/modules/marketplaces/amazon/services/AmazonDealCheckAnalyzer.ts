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
import { DealCheckAnalysis, DealCheckFilterOutput, DealCheckOffer } from "@/modules/marketplaces/amazon/types/deal-check";
import { AmazonDealCheckOutputValidator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckOutputValidator";
import { AmazonDealCheckPromptBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckPromptBuilder";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output";
import { ClaudeCliContent, ClaudeCliRun, ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MAX_VALUATION_OFFERS = 10;
const MAX_QUERIES = 2;

const SITES: [Site, string][] = [
  ["ceneo", "Ceneo"],
  ["skapiec", "Skąpiec"],
  ["allegro", "Allegro"],
];

// Three `claude -p` stages: the product stage reads the Amazon product details and returns up to two search queries, the
// scrapers search Ceneo, Skąpiec and Allegro with each, the filter stage keeps the offers whose
// image is similar to the Amazon one, and the valuation stage checks the first of them in search order, gives their
// quantities and estimates the price.
// Pages come from the scrapers' on-demand processes through OnDemandQueue.
export class AmazonDealCheckAnalyzer {
  private claude;
  private queue;
  private logger;
  private validator;
  private promptBuilder;

  constructor(
    claude = new ClaudeCliService(),
    queue = OnDemandQueue.getInstance(),
    logger = SystemLogService.getInstance(),
    validator = new AmazonDealCheckOutputValidator(),
    promptBuilder = new AmazonDealCheckPromptBuilder()
  ) {
    this.claude = claude;
    this.queue = queue;
    this.logger = logger;
    this.validator = validator;
    this.promptBuilder = promptBuilder;
  }

  async getAnalysis(ad: AmazonAdSelectDto): Promise<DealCheckAnalysis | undefined> {
    const details = await this.getDetails(ad);
    const productPrompt = this.promptBuilder.getProductPrompt(ad, details);
    const product = await this.claude.run(
      productPrompt,
      AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
      AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
      "sonnet",
      "low"
    );
    if (!this.validator.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }

    const queries = _.uniq(product.output.queries.map((query) => query.trim()).filter(Boolean)).slice(0, MAX_QUERIES);
    const offers = await this.getOffers(queries);
    const filter = ad.image && offers.some(({ image }) => image) ? await this.runFilter(ad, offers) : undefined;
    if (filter && !this.validator.isFilterOutput(filter.output)) {
      this.logNoAnswer(ad, "filter", filter.output);
      return;
    }
    const filtered = filter ? (filter.output as DealCheckFilterOutput).offers : null;
    const matching = filtered ? this.getKept(offers, filtered) : offers;
    const candidates = matching.slice(0, MAX_VALUATION_OFFERS);

    const valuationContent = this.promptBuilder.getValuationContent(ad, productPrompt, candidates);
    const runValuation = () => {
      return this.runWithImages(ad, "valuation", valuationContent, (content) => {
        return this.claude.run(content, AMAZON_DEAL_CHECK_VALUATION_PROMPT, AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
      });
    };
    let valuation = await runValuation();
    if (!this.validator.isValuationOutput(valuation.output)) {
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} retried the valuation stage`, {
        asin: ad.asin,
        answer: valuation.output,
      });
      valuation = await runValuation();
    }
    if (!this.validator.isValuationOutput(valuation.output)) {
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
        this.promptBuilder.getFilterContent(ad, offers),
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

  // The offers under the given 1-based numbers and the offers without an image, which the filter did not see
  private getKept(offers: DealCheckOffer[], numbers: number[]) {
    return offers.filter(({ image }, index) => !image || numbers.includes(index + 1));
  }

  // null when the request failed or the product page was missing
  private async getDetails(ad: AmazonAdSelectDto) {
    const output = await this.queue.request<AmazonDetailsOutput>("amazon", "details", { asin: ad.asin, tld: "pl" });
    return output && this.promptBuilder.getDetailsLines(output).length ? output : null;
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

  // A percentage as a rating from 0 to 5 rounded to halves
  private toRating(percent: number) {
    return Math.round(percent / 10) / 2;
  }

  private logNoAnswer(ad: AmazonAdSelectDto, stage: string, output: unknown) {
    this.logger.error("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} returned no answer`, {
      asin: ad.asin,
      stage,
      answer: output,
    });
  }
}
