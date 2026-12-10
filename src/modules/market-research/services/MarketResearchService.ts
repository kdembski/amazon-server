import { CeneoSearchParser } from "@/modules/market-research/services/CeneoSearchParser";
import { SkapiecSearchParser } from "@/modules/market-research/services/SkapiecSearchParser";
import { MarketOffer, MarketOffers } from "@/modules/market-research/types/market-offer";
import { BrowserFetcher } from "@/shared/http/BrowserFetcher";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

interface Site {
  name: string;
  getUrl(query: string): string;
  parser: { getOffers(html: string): MarketOffer[] };
  isBlocked?(html: string): boolean;
}

// Searches Polish price comparison sites for consumer prices in PLN.
export class MarketResearchService {
  private fetcher;
  private logger;
  private ceneo: Site;
  private skapiec: Site;

  constructor(
    fetcher = new BrowserFetcher(),
    ceneoParser = new CeneoSearchParser(),
    skapiecParser = new SkapiecSearchParser(),
    logger = SystemLogService.getInstance()
  ) {
    this.fetcher = fetcher;
    this.logger = logger;
    this.ceneo = {
      name: "Ceneo",
      getUrl: (query) => `https://www.ceneo.pl/;szukaj-${query}`,
      parser: ceneoParser,
      isBlocked: (html) => ceneoParser.isBlocked(html),
    };
    this.skapiec = {
      name: "Skąpiec",
      getUrl: (query) => `https://www.skapiec.pl/szukaj?query=${query}`,
      parser: skapiecParser,
    };
  }

  // Each site takes the queries in order until one returns offers.
  async getOffers(queries: string[]): Promise<MarketOffers> {
    const [ceneo, skapiec] = await Promise.all([
      this.getSiteOffers(this.ceneo, queries),
      this.getSiteOffers(this.skapiec, queries),
    ]);
    return { ceneo, skapiec };
  }

  private async getSiteOffers(site: Site, queries: string[]) {
    let failures = 0;
    for (const query of queries) {
      try {
        const html = await this.fetcher.getHtml(site.getUrl(this.encode(query)), site.isBlocked);
        const offers = site.parser.getOffers(html);
        if (offers.length) return offers;
      } catch (error) {
        failures++;
        this.logger.warn("MarketResearchService", `Searching ${site.name} failed`, { query, error });
      }
    }
    return queries.length && failures === queries.length ? null : [];
  }

  private encode(query: string) {
    return query.trim().split(/\s+/).map(encodeURIComponent).join("+");
  }
}
