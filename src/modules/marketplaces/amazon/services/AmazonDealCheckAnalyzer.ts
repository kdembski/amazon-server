import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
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
  DealCheckMarketQuery,
  DealCheckProductOutput,
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output";
import { SearchOffer, SearchOffers } from "@/modules/on-demand/types/search-offer";
import { ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const MIN_REASONING_WORDS = 3;
const NO_DATA = "brak danych";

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

// Two `claude -p` stages: the product stage reads the Amazon product details and returns a search query, the scrapers
// search the price comparison sites with it, and the valuation stage prices the product from the offers found.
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
    const product = await this.claude.run(productPrompt, AMAZON_DEAL_CHECK_PRODUCT_PROMPT, AMAZON_DEAL_CHECK_PRODUCT_SCHEMA);
    if (!this.isProductOutput(product.output)) {
      this.logNoAnswer(ad, "product", product.output);
      return;
    }
    const productOutput = product.output;

    const offers = await this.getOffers(this.getSearch(ad, productOutput.marketQuery));
    const valuationPrompt = this.getValuationPrompt(productPrompt, offers);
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

  // Trimmed, without blank or repeated words; null when there is nothing to search for. The product stage sometimes
  // excludes a word of the product itself, so the words of the title are never excluded.
  private getSearch(ad: AmazonAdSelectDto, marketQuery: DealCheckMarketQuery | null): DealCheckMarketQuery | null {
    const query = marketQuery?.query.trim();
    if (!marketQuery || !query) return null;
    const title = ad.name.toLowerCase();
    return {
      query,
      requiredWords: this.getWords(marketQuery.requiredWords),
      excludedWords: this.getWords(marketQuery.excludedWords).filter((word) => !title.includes(word.toLowerCase())),
    };
  }

  private getWords(words: string[]) {
    return [...new Set(words.map((word) => word.trim()).filter(Boolean))];
  }

  private async getOffers(search: DealCheckMarketQuery | null): Promise<SearchOffers> {
    if (!search) return { ceneo: [], skapiec: [] };
    const input = { searches: [search] };
    const [ceneo, skapiec] = await Promise.all([
      this.queue.request<SearchOutput>("ceneo", "search", input),
      this.queue.request<SearchOutput>("skapiec", "search", input),
    ]);
    const offers: SearchOffers = { ceneo: ceneo?.offers ?? null, skapiec: skapiec?.offers ?? null };
    if (offers.ceneo?.length || offers.skapiec?.length) return offers;

    // Allegro goes through a single browser, so it is asked only when the comparison sites found nothing
    const allegro = await this.queue.request<SearchOutput>("allegro", "search", input);
    return { ...offers, allegro: allegro?.offers ?? null };
  }

  private isProductOutput(output: unknown): output is DealCheckProductOutput {
    const { listingQuery, marketQuery } = (output ?? {}) as Partial<DealCheckProductOutput>;
    return typeof listingQuery === "string" && (marketQuery === null || this.isMarketQuery(marketQuery));
  }

  private isMarketQuery(item: unknown): item is DealCheckMarketQuery {
    const { query, requiredWords, excludedWords } = (item ?? {}) as Partial<DealCheckMarketQuery>;
    return (
      typeof query === "string" && this.isArrayOf(requiredWords, "string") && this.isArrayOf(excludedWords, "string")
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

  private getProductPrompt(ad: AmazonAdSelectDto, details: AmazonDetailsOutput | null) {
    return [
      `Tytuł: ${ad.name}`,
      `ASIN: ${ad.asin}`,
      `Kategoria: ${ad.category.name}`,
      "Szczegóły produktu z Amazona:",
      ...(details ? [...this.getDetailsLines(details), `Stan: ${details.used ? "używany" : "nowy"}`] : [NO_DATA]),
    ].join("\n");
  }

  private getValuationPrompt(productPrompt: string, { ceneo, skapiec, allegro }: SearchOffers) {
    return [
      productPrompt,
      "Oferty produktu:",
      "Ceneo:",
      ...this.getSiteLines(ceneo),
      "Skąpiec:",
      ...this.getSiteLines(skapiec),
      ...(allegro === undefined ? [] : ["Allegro:", ...this.getSiteLines(allegro)]),
    ].join("\n");
  }

  private getSiteLines(offers: SearchOffer[] | null) {
    if (!offers) return [NO_DATA];
    if (!offers.length) return ["brak wyników"];
    return offers.map(({ name, price, marketplace, offers }) => {
      const notes = [marketplace, offers && `${offers} ofert`].filter(Boolean).join(", ");
      return `- ${name}: ${price} zł${notes && ` (${notes})`}`;
    });
  }
}
