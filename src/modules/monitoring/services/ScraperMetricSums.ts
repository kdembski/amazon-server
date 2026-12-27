import _ from "lodash";
import { ScraperMetrics } from "@/modules/monitoring/dtos/ScraperMetricDtos";
import { ScraperMetricValue } from "@/modules/monitoring/types/scraper-metric-sums.types";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";

// The scraper labels traffic with its route: proxy, direct4 or direct6
const DIRECT_ROUTES = ["direct4", "direct6"];

// Summed metric rows of one scraper or group and the KPIs computed from them
export class ScraperMetricSums {
  private sums;

  constructor(sums: ScraperMetricValue[]) {
    this.sums = sums;
  }

  getTotal(metric: string, outcomes?: string[]) {
    return _.sumBy(this.sums, (sum) => {
      const matches = sum.metric === metric && (!outcomes || (sum.outcome !== null && outcomes.includes(sum.outcome)));
      return matches ? sum.value : 0;
    });
  }

  getWasted() {
    return (
      this.getTotal("requests") -
      this.getTotal("requests", ["ok", "http_404"]) +
      this.getTotal("responses", ["captcha", "invalid", "empty", "parse_error"])
    );
  }

  getProxyBytes() {
    return this.getBytes(["proxy"]);
  }

  getDirectBytes() {
    return this.getBytes(DIRECT_ROUTES);
  }

  getItemsPerSecond({ from, to }: TimeRange) {
    const givenUp = this.getTotal("items", ["given_up"]);
    const seconds = (to.getTime() - from.getTime()) / 1000;
    return (this.getTotal("items") - givenUp) / seconds;
  }

  getMetrics(range: TimeRange): ScraperMetrics {
    const requests = this.getTotal("requests");
    const items = this.getTotal("items");
    const dataItems = this.getTotal("items", ["data"]);
    const bytesIn = this.getTotal("bytes_in");
    const bytesOut = this.getTotal("bytes_out");
    const bytes = bytesIn + bytesOut;
    const connections = this.getTotal("connections");

    return {
      itemsPerSecond: this.getItemsPerSecond(range),
      requests,
      wastedPercent: requests > 0 ? (this.getWasted() / requests) * 100 : 0,
      captchaPercent: requests > 0 ? (this.getTotal("responses", ["captcha"]) / requests) * 100 : 0,
      kbPerItem: dataItems > 0 ? bytes / 1024 / dataItems : null,
      reusePercent: requests > 0 ? Math.max(0, 1 - connections / requests) * 100 : 0,
      attemptsPerItem: items > 0 ? this.getTotal("item_attempts") / items : null,
      bytesIn,
      bytesOut,
      connections,
    };
  }

  private getBytes(routes: string[]) {
    return this.getTotal("bytes_in", routes) + this.getTotal("bytes_out", routes);
  }
}
