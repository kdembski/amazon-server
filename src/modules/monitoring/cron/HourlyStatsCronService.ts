import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { DiscordLogService } from "@/modules/monitoring/services/DiscordLogService";
import { HourlyReportCounts } from "@/modules/monitoring/types/hourly-report-counts.types";
import { BusinessLogType } from "@prisma/client";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { HOUR_MS } from "@/modules/monitoring/helpers/hours";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";
import { CronService } from "@/shared/system/CronService";

export class HourlyStatsCronService extends CronService {
  protected readonly cronTime = "00 00 */1 * * *";
  private discordService;
  private businessLogService;
  private activityCountService;
  private settingService;

  constructor(
    discordService = new DiscordLogService(),
    businessLogService = new BusinessLogService(),
    activityCountService = new ActivityCountService(),
    settingService = new SettingService(),
    logger = SystemLogService.getInstance()
  ) {
    super(logger);
    this.discordService = discordService;
    this.businessLogService = businessLogService;
    this.activityCountService = activityCountService;
    this.settingService = settingService;
  }

  async run() {
    const now = new Date();
    const counts = await this.getCounts({ from: new Date(now.getTime() - HOUR_MS), to: now });
    await this.discordService.sendHourly(counts);
    this.logger.info("HourlyStatsCronService", "Hourly report sent", { counts });
  }

  private async getCounts({ from, to }: TimeRange): Promise<HourlyReportCounts> {
    const [channels, priceDropChannels, minPrices] = await Promise.all([
      this.settingService.getCountryOutlierChannels(),
      this.settingService.getPriceDropChannels(),
      this.settingService.get("countryOutlier.minPrices"),
    ]);
    const getSentCounts = (type: BusinessLogType, list: { id: number; name: string }[]) => {
      return Promise.all(
        list.map(async ({ id, name }) => {
          return { name, count: await this.businessLogService.getCount(type, from, to, String(id)) };
        })
      );
    };
    const [scraped, comparable, channelCounts, priceDropCounts] = await Promise.all([
      this.activityCountService.getCount("ad_scraped", from, to),
      minPrices === undefined
        ? undefined
        : this.activityCountService.getCountWithMinPrices("ad_scraped", minPrices, from, to),
      getSentCounts("country_outlier_sent", channels),
      getSentCounts("price_drop_sent", priceDropChannels),
    ]);

    return { scraped, comparable, minPrices, channels: channelCounts, priceDropChannels: priceDropCounts };
  }
}
