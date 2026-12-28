import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { StatusReportService } from "@/modules/monitoring/services/StatusReportService";
import { HourlyReportCounts } from "@/modules/monitoring/types/hourly-report-counts.types";
import { BusinessLogType } from "@prisma/client";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { HOUR_MS } from "@/modules/monitoring/helpers/hours";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { CronService } from "@/shared/system/CronService";

export class HourlyStatsCronService extends CronService {
  protected readonly cronTime = "00 00 */1 * * *";
  private reportService;
  private businessLogService;
  private activityCountService;
  private settingService;

  constructor(
    reportService = new StatusReportService(),
    businessLogService = new BusinessLogService(),
    activityCountService = new ActivityCountService(),
    settingService = new SettingService(),
    logger = SystemLogService.getInstance()
  ) {
    super(logger);
    this.reportService = reportService;
    this.businessLogService = businessLogService;
    this.activityCountService = activityCountService;
    this.settingService = settingService;
  }

  async run() {
    const now = new Date();
    const counts = await this.getCounts({ from: new Date(now.getTime() - HOUR_MS), to: now });
    await this.reportService.sendHourly(counts);
    this.logger.info("HourlyStatsCronService", "Hourly report sent", { counts });
  }

  private async getCounts(range: TimeRange): Promise<HourlyReportCounts> {
    const [channels, priceDropChannels, minPrices] = await Promise.all([
      this.settingService.getCountryOutlierChannels(),
      this.settingService.getPriceDropChannels(),
      this.settingService.get("countryOutlier.minPrices"),
    ]);
    const [scrapedCounts, channelCounts, priceDropCounts] = await Promise.all([
      this.activityCountService.getScrapedCounts(minPrices, range),
      this.getSentCounts("country_outlier_sent", channels, range),
      this.getSentCounts("price_drop_sent", priceDropChannels, range),
    ]);

    return { ...scrapedCounts, channels: channelCounts, priceDropChannels: priceDropCounts };
  }

  private getSentCounts(type: BusinessLogType, channels: { id: number; name: string }[], { from, to }: TimeRange) {
    return Promise.all(
      channels.map(async ({ id, name }) => {
        return { name, count: await this.businessLogService.getCount(type, from, to, String(id)) };
      })
    );
  }
}
