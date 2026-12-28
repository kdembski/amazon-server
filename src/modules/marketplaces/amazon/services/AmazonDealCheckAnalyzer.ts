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
  DealCheckOffer,
  DealCheckValuationOffer,
  DealCheckValuedOffer,
} from "@/modules/marketplaces/amazon/types/deal-check.types";
import { AmazonDealCheckOutputValidator } from "@/modules/marketplaces/amazon/validators/AmazonDealCheckOutputValidator";
import { AmazonDealCheckPromptBuilder } from "@/modules/marketplaces/amazon/builders/AmazonDealCheckPromptBuilder";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { ClaudeCliContent } from "@/shared/claude/types/claude-cli.types";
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
    const product = await this.runProduct(productPrompt);
    if (!this.validator.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }

    const queries = this.getQueries(product.output.queries);
    const offers = await this.getOffers(queries);
    const filter = await this.runFilter(ad, offers);

    const filtered = filter && this.validator.isFilterOutput(filter.output) ? filter.output.offers : null;
    if (filter && !filtered) {
      this.logNoAnswer(ad, "filter", filter.output);
      return;
    }

    const matching = filtered ? this.getMatching(offers, filtered) : offers;
    const candidates = matching.slice(0, MAX_VALUATION_OFFERS);

    const valuation = await this.runValuation(
      ad,
      this.promptBuilder.getValuationContent(ad, productPrompt, candidates)
    );
    if (!this.validator.isValuationOutput(valuation.output)) {
      this.logNoAnswer(ad, "valuation", valuation.output);
      return;
    }

    const { offers: kept, ...valuationOutput } = valuation.output;

    return {
      output: { queries, ...valuationOutput },
      offers: this.getValuedOffers(candidates, kept),
      usage: { product: product.usage, ...(filter && { filter: filter.usage }), valuation: valuation.usage },
      sources: { details, offers, filtered, candidates: candidates.map((offer) => offers.indexOf(offer) + 1) },
    };
  }

  private runProduct(prompt: string) {
    return this.claude.run(prompt, AMAZON_DEAL_CHECK_PRODUCT_PROMPT, AMAZON_DEAL_CHECK_PRODUCT_SCHEMA, {
      model: "sonnet",
      effort: "low",
    });
  }

  private getQueries(queries: string[]) {
    return _.uniq(queries.map((query) => query.trim()).filter(Boolean)).slice(0, MAX_QUERIES);
  }

  // Without images the filter has nothing to compare; it is skipped then and after a failed call, keeping every offer
  private async runFilter(ad: AmazonAdSelectDto, offers: DealCheckOffer[]) {
    if (!ad.image || !offers.some(({ image }) => image)) return;

    try {
      return await this.claude.run(
        this.promptBuilder.getFilterContent(ad, offers),
        AMAZON_DEAL_CHECK_FILTER_PROMPT,
        AMAZON_DEAL_CHECK_FILTER_SCHEMA,
        { model: "haiku", effort: "low", cached: false }
      );
    } catch (error) {
      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} skipped the filter stage`, {
        asin: ad.asin,
        error,
      });
      return;
    }
  }

  // Repeated once after an invalid answer
  private async runValuation(ad: AmazonAdSelectDto, content: ClaudeCliContent[]) {
    const run = await this.runValuationOnce(ad, content);
    if (this.validator.isValuationOutput(run.output)) return run;

    this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} retried the valuation stage`, {
      asin: ad.asin,
      answer: run.output,
    });
    return this.runValuationOnce(ad, content);
  }

  // An image the API cannot fetch fails the whole call, so it is repeated without images
  private async runValuationOnce(ad: AmazonAdSelectDto, content: ClaudeCliContent[]) {
    const run = (parts: ClaudeCliContent[]) => {
      return this.claude.run(parts, AMAZON_DEAL_CHECK_VALUATION_PROMPT, AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
    };

    try {
      return await run(content);
    } catch (error) {
      const texts = content.filter((part) => typeof part === "string");
      if (texts.length === content.length) throw error;

      this.logger.warn("AmazonDealCheckAnalyzer", `Deal check of ${ad.asin} ran the valuation stage without images`, {
        asin: ad.asin,
        error,
      });
      return run(texts);
    }
  }

  // The offers under the given 1-based numbers and the offers without an image, which the filter did not see
  private getMatching(offers: DealCheckOffer[], numbers: number[]) {
    return offers.filter(({ image }, index) => !image || numbers.includes(index + 1));
  }

  // The candidates the valuation stage kept, under their 1-based numbers; a number of no candidate is left out
  private getValuedOffers(candidates: DealCheckOffer[], kept: DealCheckValuationOffer[]): DealCheckValuedOffer[] {
    return _.uniqBy(kept, "offer").flatMap(({ offer, quantity, match, quality }) => {
      const found = candidates[offer - 1];
      return found ? [{ ...found, quantity, match: this.toRating(match), quality: this.toRating(quality) }] : [];
    });
  }

  // null when the request failed or the product page was missing; the used flag alone counts as details
  private async getDetails(ad: AmazonAdSelectDto) {
    const output = await this.queue.request<AmazonDetailsOutput>("amazon", "details", { asin: ad.asin, tld: "pl" });
    if (!output) return null;

    return output.used || this.promptBuilder.getDetailsLines(output).length ? output : null;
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
