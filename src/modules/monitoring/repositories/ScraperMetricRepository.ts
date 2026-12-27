import { BatchDeleter } from "@/shared/common/repositories/BatchDeleter";
import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";
import { ScraperBreakdownKey, ScraperCountKey } from "@/modules/monitoring/dtos/ScraperMetricDtos";
import {
  ScraperGroupHourSum,
  ScraperMetricGroupSum,
  ScraperMetricSum,
  ScraperStatusSum,
} from "@/modules/monitoring/types/scraper-metric-sums.types";
import { HOUR_MS } from "@/modules/monitoring/helpers/hours";

const SUMMARY_METRICS = [
  "requests",
  "responses",
  "items",
  "item_attempts",
  "connections",
  "bytes_in",
  "bytes_out",
];
const STATUS_METRICS = ["cpu_percent", "requests", "items", "pending", "open_connections"];

export class ScraperMetricRepository {
  private batchDeleter;
  private prisma;
  private delegate;

  constructor(prisma = PrismaClient.getInstance(), batchDeleter = new BatchDeleter(prisma)) {
    this.batchDeleter = batchDeleter;
    this.prisma = prisma;
    this.delegate = prisma.scraperMetric;
  }

  async createMany(data: Prisma.ScraperMetricCreateManyInput[]) {
    const { count } = await this.delegate.createMany({ data });
    return count;
  }

  async getSumByScraper(from: Date, to: Date, hourly = false): Promise<ScraperMetricSum[]> {
    const groups = await this.getDelegate(hourly).groupBy({
      by: ["scraper", "metric", "outcome"],
      where: this.getSummaryWhere(from, to),
      _sum: { value: true },
    });

    return groups.map((group) => ({
      scraper: group.scraper,
      metric: group.metric,
      outcome: group.outcome,
      value: group._sum.value ?? 0,
    }));
  }

  async getSumByScraperAnd(
    by: ScraperBreakdownKey,
    from: Date,
    to: Date,
    hourly = false
  ): Promise<ScraperMetricGroupSum[]> {
    const groups = await this.getDelegate(hourly).groupBy({
      by: ["scraper", by, "metric", "outcome"],
      where: this.getSummaryWhere(from, to),
      _sum: { value: true },
    });

    return groups.map((group) => ({
      scraper: group.scraper,
      group: group[by],
      metric: group.metric,
      outcome: group.outcome,
      value: group._sum.value ?? 0,
    }));
  }

  // Every report carries cpu_percent
  async getReportingScrapers(since: Date) {
    const groups = await this.delegate.groupBy({
      by: ["scraper"],
      where: { periodStart: { gte: since }, metric: "cpu_percent" },
    });

    return groups.map((group) => group.scraper);
  }

  // reports = reports with the metric, which gauges are averaged over
  async getStatusSums(from: Date): Promise<ScraperStatusSum[]> {
    const rows = await this.prisma.$queryRaw<(ScraperMetricSum & { reports: bigint })[]>`
      SELECT scraper, metric, outcome, SUM(value) AS value,
        COUNT(DISTINCT periodStart) AS reports
      FROM ScraperMetric
      WHERE periodStart >= ${from} AND metric IN (${Prisma.join(STATUS_METRICS)})
      GROUP BY scraper, metric, outcome`;
    return rows.map((row) => ({ ...row, value: Number(row.value), reports: Number(row.reports) }));
  }

  // hour = epoch seconds of the UTC hour start, independent of the session time zone
  async getSumByScraperAndHour(from: Date, to: Date, hourly = false) {
    const rows = await this.prisma.$queryRaw<(ScraperMetricSum & { hour: bigint })[]>`
      SELECT scraper, metric, outcome,
        CAST(FLOOR(UNIX_TIMESTAMP(periodStart) / 3600) * 3600 AS SIGNED) AS hour,
        SUM(value) AS value
      FROM ${this.getTable(hourly)}
      WHERE periodStart >= ${from} AND periodStart < ${to}
        AND metric IN (${Prisma.join(SUMMARY_METRICS)})
      GROUP BY scraper, metric, outcome, hour`;
    return rows.map((row) => ({ ...row, hour: Number(row.hour), value: Number(row.value) }));
  }

  // Per country, rows without one (connections and bytes of older scrapers) are left out
  async getSumByHourAnd(by: ScraperCountKey, from: Date, to: Date, hourly = false) {
    const column = Prisma.raw(by);
    const rows = await this.prisma.$queryRaw<(Omit<ScraperGroupHourSum, "hour"> & { hour: bigint })[]>`
      SELECT ${column} AS \`group\`, metric, outcome,
        CAST(FLOOR(UNIX_TIMESTAMP(periodStart) / 3600) * 3600 AS SIGNED) AS hour,
        SUM(value) AS value
      FROM ${this.getTable(hourly)}
      WHERE periodStart >= ${from} AND periodStart < ${to}
        AND metric IN (${Prisma.join(SUMMARY_METRICS)})
        AND ${column} IS NOT NULL
      GROUP BY ${column}, metric, outcome, hour`;
    return rows.map((row) => ({ ...row, hour: Number(row.hour), value: Number(row.value) }));
  }

  async getCountryCodes() {
    const countries = await this.prisma.amazonCountry.findMany({
      select: { tld: true, country: { select: { code: true } } },
    });
    return Object.fromEntries(countries.map(({ tld, country }) => [tld, country.code]));
  }

  // End of the newest rolled-up hour
  async getRolledUpUntil() {
    const { _max } = await this.prisma.scraperMetricHourly.aggregate({
      _max: { periodStart: true },
    });
    return _max.periodStart && new Date(_max.periodStart.getTime() + HOUR_MS);
  }

  async getOldestPeriodStart() {
    const { _min } = await this.delegate.aggregate({ _min: { periodStart: true } });
    return _min.periodStart;
  }

  // READ COMMITTED reads ScraperMetric without next-key locks, which deadlocked with concurrent metric inserts
  async rollUpHour(hour: Date) {
    const end = new Date(hour.getTime() + HOUR_MS);
    const [, inserted] = await this.prisma.$transaction([
      this.prisma.scraperMetricHourly.deleteMany({ where: { periodStart: hour } }),
      this.prisma.$executeRaw`
        INSERT INTO ScraperMetricHourly (scraper, site, type, metric, country, outcome, value, periodStart)
        SELECT scraper, site, type, metric, country, outcome, SUM(value), ${hour}
        FROM ScraperMetric
        WHERE periodStart >= ${hour} AND periodStart < ${end}
          AND metric IN (${Prisma.join(SUMMARY_METRICS)})
        GROUP BY scraper, site, type, metric, country, outcome`,
    ], { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    return inserted;
  }

  async deleteOlderThan(date: Date, batchSize = 10_000) {
    const total = await this.batchDeleter.deleteOlderThan("ScraperMetric", "periodStart", date, batchSize);
    await this.prisma.scraperMetricHourly.deleteMany({ where: { periodStart: { lt: date } } });
    return total;
  }

  // The hourly table has every column the sums read, under the same names
  private getDelegate(hourly: boolean) {
    return hourly ? (this.prisma.scraperMetricHourly as unknown as typeof this.delegate) : this.delegate;
  }

  private getTable(hourly: boolean) {
    return Prisma.raw(hourly ? "ScraperMetricHourly" : "ScraperMetric");
  }

  private getSummaryWhere(from: Date, to: Date) {
    return { periodStart: { gte: from, lt: to }, metric: { in: SUMMARY_METRICS } };
  }
}
