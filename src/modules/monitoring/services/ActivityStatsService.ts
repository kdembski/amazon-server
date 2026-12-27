import _ from "lodash";
import { BusinessLogType } from "@prisma/client";
import { ActivityStatsDto } from "@/modules/monitoring/dtos/StatsDtos";
import { getPreviousRange, toHourPoints } from "@/modules/monitoring/helpers/hours";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { BusinessLogRepository } from "@/modules/monitoring/repositories/BusinessLogRepository";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { SettingService } from "@/modules/settings/services/SettingService";

type Row = Awaited<ReturnType<BusinessLogRepository["getSumByTypeChannelAndHour"]>>[number];

export class ActivityStatsService {
  private repository;
  private activityCountService;
  private settingService;

  constructor(
    repository = new BusinessLogRepository(),
    activityCountService = new ActivityCountService(),
    settingService = new SettingService()
  ) {
    this.repository = repository;
    this.activityCountService = activityCountService;
    this.settingService = settingService;
  }

  async get(range: TimeRange): Promise<ActivityStatsDto> {
    const previous = getPreviousRange(range);
    const [current, before, comparable, countryOutlierChannels, priceDropChannels] = await Promise.all([
      this.repository.getSumByTypeChannelAndHour(range.from, range.to),
      this.repository.getSumByTypeChannelAndHour(previous.from, previous.to),
      this.getComparable(range, previous),
      this.settingService.getCountryOutlierChannels(),
      this.settingService.getPriceDropChannels(),
    ]);

    return {
      series: this.getSeries(current),
      totals: this.getTotals(current),
      previousTotals: this.getTotals(before),
      comparable,
      countryOutlierChannels: this.toChannels(countryOutlierChannels),
      priceDropChannels: this.toChannels(priceDropChannels),
    };
  }

  private getSeries(rows: Row[]) {
    const groups = _.groupBy(rows, (row) => `${row.type}\u0000${row.channel ?? ""}`);

    return _.sortBy(Object.values(groups), [
      (group) => group[0].type,
      (group) => group[0].channel ?? "",
    ]).map((group) => ({
      type: group[0].type,
      channel: group[0].channel,
      points: toHourPoints(group),
    }));
  }

  private toChannels(channels: { id: number; name: string }[]) {
    return channels.map(({ id, name }) => ({ id: String(id), name }));
  }

  private async getComparable(range: TimeRange, previous: TimeRange) {
    const minPrices = await this.settingService.get("countryOutlier.minPrices");
    if (minPrices === undefined) return undefined;

    const [points, previousTotal] = await Promise.all([
      this.activityCountService.getHourlyCountWithMinPrices("ad_scraped", minPrices, range.from, range.to),
      this.activityCountService.getCountWithMinPrices("ad_scraped", minPrices, previous.from, previous.to),
    ]);

    return { minPrices, total: _.sumBy(points, "value"), previousTotal, points };
  }

  private getTotals(rows: Row[]) {
    const totals = Object.fromEntries(
      Object.values(BusinessLogType).map((type) => [type, 0])
    ) as Record<BusinessLogType, number>;
    rows.forEach((row) => (totals[row.type] += row.value));

    return totals;
  }
}
