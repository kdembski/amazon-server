import _ from "lodash";
import { floorHour } from "@/modules/monitoring/helpers/hours";
import { BusinessLogCreateMapper } from "@/modules/monitoring/mappers/BusinessLogCreateMapper";
import { BusinessLogRepository } from "@/modules/monitoring/repositories/BusinessLogRepository";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import { ActivityCount } from "@/modules/monitoring/types/activity-count.types";
import { ScrapedCounts } from "@/modules/monitoring/types/scraped-counts.types";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { BusinessLogType, Marketplace } from "@prisma/client";

// Counts high-volume events in memory; flush stores one BusinessLog per type and marketplace with data.count
export class ActivityCountService {
  private repository;
  private counter;
  private mapper;

  constructor(
    repository = new BusinessLogRepository(),
    counter = ActivityCounter.getInstance(),
    mapper = new BusinessLogCreateMapper(),
  ) {
    this.repository = repository;
    this.counter = counter;
    this.mapper = mapper;
  }

  increment(type: BusinessLogType, marketplace: Marketplace, countryIds: number[] = []) {
    const ids = _.uniq(countryIds);
    this.add({
      type,
      marketplace,
      count: 1,
      prices: ids.length ? { [ids.length]: 1 } : {},
      countries: Object.fromEntries(ids.map((id) => [id, 1])),
    });
  }

  incrementBy(type: BusinessLogType, marketplace: Marketplace, count: number) {
    if (count === 0) return;
    this.add({ type, marketplace, count, prices: {}, countries: {} });
  }

  // Increments during the write go to a new map; a failed write puts its counts back
  async flush() {
    const counts = [...this.counter.counts.values()];
    if (!counts.length) return;
    this.counter.counts = new Map();

    try {
      await this.repository.createMany(
        counts.map(({ type, marketplace, count, prices, countries }) => {
          return this.mapper.toCreateInput({
            type,
            marketplace,
            data: { count, prices, countries },
          });
        }),
      );
    } catch (error) {
      counts.forEach((count) => this.add(count));
      throw error;
    }
  }

  // Events counted in memory and not stored yet
  getPendingCount() {
    return _.sumBy([...this.counter.counts.values()], "count");
  }

  async getScrapedCounts(minPrices: number | undefined, { from, to }: TimeRange): Promise<ScrapedCounts> {
    const [scraped, comparable] = await Promise.all([
      this.repository.getSum("ad_scraped", from, to),
      minPrices === undefined ? undefined : this.getCountWithMinPrices("ad_scraped", minPrices, from, to),
    ]);

    return { scraped, comparable, minPrices };
  }

  async getCountWithMinPrices(type: BusinessLogType, minPrices: number, from: Date, to: Date) {
    const points = await this.getHourlyCountWithMinPrices(type, minPrices, from, to);
    return _.sumBy(points, "value");
  }

  async getHourlyCountWithMinPrices(type: BusinessLogType, minPrices: number, from: Date, to: Date) {
    const rows = await this.repository.getData(type, from, to);
    const hours = _.groupBy(rows, (row) => floorHour(row.createdAt).toISOString());
    return _.sortBy(Object.entries(hours), ([t]) => t).map(([t, hourRows]) => {
      return { t, value: _.sumBy(hourRows, (row) => this.countWithMinPrices(row.data, minPrices)) };
    });
  }

  private countWithMinPrices(data: unknown, minPrices: number) {
    const { prices = {} } = data as { prices?: Record<string, number> };
    return _.sumBy(Object.entries(prices), ([n, count]) => (Number(n) >= minPrices ? count : 0));
  }

  private add(entry: ActivityCount) {
    const key = `${entry.type}:${entry.marketplace}`;
    const current = this.counter.counts.get(key);
    if (!current) {
      this.counter.counts.set(key, entry);
      return;
    }

    current.count += entry.count;
    this.addCounts(current.prices, entry.prices);
    this.addCounts(current.countries, entry.countries);
  }

  private addCounts(target: Record<string, number>, source: Record<string, number>) {
    Object.entries(source).forEach(([key, count]) => {
      target[key] = (target[key] ?? 0) + count;
    });
  }
}
