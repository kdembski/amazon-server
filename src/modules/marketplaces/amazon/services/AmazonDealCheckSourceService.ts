import _ from "lodash";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonDealCheckPromptBuilder } from "@/modules/marketplaces/amazon/builders/AmazonDealCheckPromptBuilder";
import { AmazonAdDetailsService } from "@/modules/marketplaces/amazon/services/AmazonAdDetailsService";
import { DEAL_CHECK_SITES } from "@/modules/marketplaces/amazon/helpers/deal-check-sites";
import { DealCheckOffer } from "@/modules/marketplaces/amazon/types/deal-check.types";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { AmazonDetailsOutput, SearchOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

// The pages a deal check reads, from the scrapers' on-demand processes through OnDemandQueue
export class AmazonDealCheckSourceService {
  private queue;
  private promptBuilder;
  private adDetailsService;
  private logger;

  constructor(
    queue = OnDemandQueue.getInstance(),
    promptBuilder = new AmazonDealCheckPromptBuilder(),
    adDetailsService = new AmazonAdDetailsService(),
    logger = SystemLogService.getInstance()
  ) {
    this.queue = queue;
    this.promptBuilder = promptBuilder;
    this.adDetailsService = adDetailsService;
    this.logger = logger;
  }

  // null when the request failed or the product page was missing; the used flag alone counts as details
  async getDetails(ad: AmazonAdSelectDto) {
    const output = await this.queue.request<AmazonDetailsOutput>("amazon", "details", { asin: ad.asin, tld: "pl" });
    if (!output) return null;

    const hasDetails = output.used || this.promptBuilder.getDetailsLines(output).length > 0;
    if (!hasDetails) return null;

    await this.storeDetails(ad, output);
    return output;
  }

  // Every query on every site in parallel; a request that failed adds nothing, an offer both queries found comes once
  async getOffers(queries: string[]): Promise<DealCheckOffer[]> {
    const searches = queries.flatMap((query) => DEAL_CHECK_SITES.map(({ site, label }) => ({ query, site, label })));
    const outputs = await Promise.all(
      searches.map(({ query, site }) => this.queue.request<SearchOutput>(site, "search", { query }))
    );
    const offers = outputs.flatMap((output, index) => {
      return (output?.offers ?? []).map((offer) => ({ ...offer, site: searches[index].label }));
    });
    return _.uniqBy(offers, ({ site, name, price, url }) => [site, name, price, url].join("\n"));
  }

  private async storeDetails(ad: AmazonAdSelectDto, details: AmazonDetailsOutput) {
    try {
      await this.adDetailsService.store(ad.id, details);
    } catch (error) {
      this.logger.error("AmazonDealCheckSourceService", `Saving the details of ${ad.asin} failed`, {
        asin: ad.asin,
        error,
      });
    }
  }
}
