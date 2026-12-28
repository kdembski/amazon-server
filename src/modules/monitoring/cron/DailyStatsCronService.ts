import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { StatusReportService } from "@/modules/monitoring/services/StatusReportService";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { DailyReportSectionI } from "@/shared/common/interfaces/DailyReportSectionI";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { CronService } from "@/shared/system/CronService";

export class DailyStatsCronService extends CronService {
  protected readonly cronTime = "00 00 20 * * *";
  private sections;
  private reportService;
  private activityCountService;
  private settingService;

  constructor(
    sections: DailyReportSectionI[],
    reportService = new StatusReportService(),
    activityCountService = new ActivityCountService(),
    settingService = new SettingService(),
    logger = SystemLogService.getInstance()
  ) {
    super(logger);
    this.sections = sections;
    this.reportService = reportService;
    this.activityCountService = activityCountService;
    this.settingService = settingService;
  }

  async run() {
    const { from, to } = this.getLastDay();
    const fields = await Promise.all(this.sections.map((section) => section.getField(from, to)));
    const minPrices = await this.settingService.get("countryOutlier.minPrices");
    const counts = await this.activityCountService.getScrapedCounts(minPrices, { from, to });

    await this.reportService.sendDaily(fields, counts);
    this.logger.info("DailyStatsCronService", "Daily report sent", {
      scraped: counts.scraped,
      comparable: counts.comparable,
      sections: fields.map((field) => field.name),
    });
  }

  private getLastDay(): TimeRange {
    const to = new Date();
    const from = new Date(to);
    from.setHours(from.getHours() - 24);

    return { from, to };
  }
}
