import _ from "lodash";
import { LogLevelCounts, LogStatsDto } from "@/modules/monitoring/dtos/StatsDtos";
import { getPreviousRange, toHourIso } from "@/modules/monitoring/helpers/hours";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { SystemLogRepository } from "@/shared/logging/repositories/SystemLogRepository";

const LEVELS = ["error", "warn"] as const;
const TOP_SOURCES = 10;

interface Count {
  level: "error" | "warn";
  value: number;
}

export class LogStatsService {
  private repository;

  constructor(repository = new SystemLogRepository()) {
    this.repository = repository;
  }

  async get(range: TimeRange): Promise<LogStatsDto> {
    const previous = getPreviousRange(range);
    const [current, before, sources] = await Promise.all([
      this.repository.getCountByLevelAndHour(range.from, range.to),
      this.repository.getCountByLevelAndHour(previous.from, previous.to),
      this.repository.getCountBySourceAndLevel(range.from, range.to),
    ]);

    const series = LEVELS.map((level) => ({
      level,
      points: _.sortBy(
        current.filter((row) => row.level === level),
        "hour"
      ).map((row) => ({ t: toHourIso(row.hour), value: row.value })),
    }));
    const topSources = _.sortBy(
      Object.entries(_.groupBy(sources, "source")).map(([source, rows]) => ({
        source,
        ...this.getTotals(rows),
      })),
      [(row) => -(row.error + row.warn), "source"]
    ).slice(0, TOP_SOURCES);

    return { series, totals: this.getTotals(current), previousTotals: this.getTotals(before), topSources };
  }

  private getTotals(rows: Count[]): LogLevelCounts {
    const totals = { error: 0, warn: 0 };
    rows.forEach((row) => (totals[row.level] += row.value));
    return totals;
  }
}
