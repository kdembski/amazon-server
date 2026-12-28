import _ from "lodash";
import {
  ScraperBreakdownDto,
  ScraperCountSeries,
  ScraperCountSeriesDto,
  ScraperMetricSummaryDto,
  ScraperSeriesDto,
} from "@/modules/monitoring/dtos/ScraperMetricDtos";
import { ScraperBreakdownKey } from "@/modules/monitoring/types/scraper-breakdown-key.types";
import { ScraperGroupHourSum } from "@/modules/monitoring/types/scraper-metric-sums.types";
import { compareScrapers } from "@/modules/monitoring/helpers/compare-scrapers";
import { HOUR_MS, getPreviousRange, toHourIso } from "@/modules/monitoring/helpers/hours";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { CountryCodeSourceI } from "@/modules/monitoring/interfaces/CountryCodeSourceI";
import { ScraperMetricRepository } from "@/modules/monitoring/repositories/ScraperMetricRepository";
import { ScraperMetricRollupService } from "@/modules/monitoring/services/ScraperMetricRollupService";
import { ScraperMetricSums } from "@/modules/monitoring/services/ScraperMetricSums";

export class ScraperStatsService {
  private countryCodeSources;
  private repository;
  private rollupService;

  constructor(
    countryCodeSources: CountryCodeSourceI[],
    repository = new ScraperMetricRepository(),
    rollupService = new ScraperMetricRollupService(repository)
  ) {
    this.countryCodeSources = countryCodeSources;
    this.repository = repository;
    this.rollupService = rollupService;
  }

  async getSummaries(range: TimeRange): Promise<ScraperMetricSummaryDto[]> {
    const previous = getPreviousRange(range);
    const rolledUpUntil = await this.rollupService.getRolledUpUntil();
    const getSums = (timeRange: TimeRange) => {
      return this.rollupService.getPartSums(timeRange, rolledUpUntil, (part) => this.repository.getSumByScraper(part));
    };
    const [current, before] = await Promise.all([getSums(range), getSums(previous)]);

    const currentByScraper = _.groupBy(current, "scraper");
    const previousByScraper = _.groupBy(before, "scraper");

    return Object.keys(currentByScraper)
      .sort(compareScrapers)
      .map((scraper) => {
        const sums = new ScraperMetricSums(currentByScraper[scraper]);
        const previousSums = new ScraperMetricSums(previousByScraper[scraper] ?? []);
        const summary = sums.getMetrics(range);

        return {
          scraper,
          ...summary,
          itemsPerSecondDiff: summary.itemsPerSecond - previousSums.getItemsPerSecond(previous),
          previousRequests: previousSums.getTotal("requests"),
          proxyBytes: sums.getProxyBytes(),
          previousProxyBytes: previousSums.getProxyBytes(),
          directBytes: sums.getDirectBytes(),
          previousDirectBytes: previousSums.getDirectBytes(),
        };
      });
  }

  async getBreakdown(range: TimeRange, by: ScraperBreakdownKey): Promise<ScraperBreakdownDto[]> {
    const rows = await this.rollupService.getPartSums(
      range,
      await this.rollupService.getRolledUpUntil(),
      (part) => this.repository.getSumByScraperAnd(by, part)
    );
    // Metrics without a country (connections, bytes) would form a group of their own
    const groups = _.groupBy(
      rows.filter((row) => row.group !== null),
      (row) => JSON.stringify([row.scraper, row.group])
    );

    return Object.values(groups)
      .map((groupRows) => ({
        scraper: groupRows[0].scraper,
        group: groupRows[0].group as string,
        ...new ScraperMetricSums(groupRows).getMetrics(range),
      }))
      .sort((a, b) => compareScrapers(a.scraper, b.scraper) || a.group.localeCompare(b.group));
  }

  async getSeries(range: TimeRange): Promise<ScraperSeriesDto[]> {
    const rows = await this.rollupService.getPartSums(
      range,
      await this.rollupService.getRolledUpUntil(),
      (part) => this.repository.getSumByHourAnd("scraper", part)
    );

    return this.groupByGroupAndHour(rows).map(([scraper, hours]) => ({
      scraper,
      points: hours.map(([hour, sums]) => {
        const hourStart = hour * 1000;
        const from = new Date(Math.max(hourStart, range.from.getTime()));
        const to = new Date(Math.min(hourStart + HOUR_MS, range.to.getTime()));
        const { itemsPerSecond, wastedPercent, captchaPercent, requests } = sums.getMetrics({ from, to });

        return { t: toHourIso(hour), itemsPerSecond, wastedPercent, captchaPercent, requests };
      }),
    }));
  }

  async getCountSeries(range: TimeRange): Promise<ScraperCountSeriesDto> {
    const rolledUpUntil = await this.rollupService.getRolledUpUntil();
    const [[scraper, country], countryCodes] = await Promise.all([
      Promise.all(
        (["scraper", "country"] as const).map((by) => {
          return this.rollupService.getPartSums(range, rolledUpUntil, (part) => {
            return this.repository.getSumByHourAnd(by, part);
          });
        })
      ),
      this.getCountryCodes(),
    ]);
    const countries = this.toCountSeries(country).map((series) => {
      return { ...series, countryCode: countryCodes[series.group] };
    });

    return { scraper: this.toCountSeries(scraper), country: countries };
  }

  private async getCountryCodes(): Promise<Record<string, string>> {
    const codes = await Promise.all(this.countryCodeSources.map((source) => source.getCountryCodes()));
    return Object.assign({}, ...codes);
  }

  private toCountSeries(rows: ScraperGroupHourSum[]): ScraperCountSeries[] {
    return this.groupByGroupAndHour(rows).map(([group, hours]) => ({
      group,
      points: hours.map(([hour, sums]) => ({
        t: toHourIso(hour),
        requests: sums.getTotal("requests"),
        wasted: sums.getWasted(),
        captcha: sums.getTotal("responses", ["captcha"]),
        http503: sums.getTotal("requests", ["http_503"]),
        items: sums.getTotal("items"),
        itemAttempts: sums.getTotal("item_attempts"),
        proxyBytes: sums.getProxyBytes(),
        directBytes: sums.getDirectBytes(),
      })),
    }));
  }

  // Sums per group and hour, both sorted ascending
  private groupByGroupAndHour(rows: ScraperGroupHourSum[]) {
    return Object.entries(_.groupBy(rows, "group"))
      .sort(([a], [b]) => compareScrapers(a, b))
      .map(([group, groupRows]) => {
        const hours = Object.entries(_.groupBy(groupRows, "hour"))
          .map(([hour, hourRows]): [number, ScraperMetricSums] => [Number(hour), new ScraperMetricSums(hourRows)])
          .sort(([a], [b]) => a - b);
        return [group, hours] as const;
      });
  }
}
