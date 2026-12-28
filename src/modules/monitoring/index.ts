import { AppModule } from "@/shared/system/types/app-module.types";
import { ScraperMetricController } from "@/modules/monitoring/controllers/ScraperMetricController";
import { CountryCodeSourceI } from "@/modules/monitoring/interfaces/CountryCodeSourceI";
import { ScraperStatsService } from "@/modules/monitoring/services/ScraperStatsService";
import { ScraperRouter } from "@/modules/monitoring/routes/ScraperRouter";
import { StatsRouter } from "@/modules/monitoring/routes/StatsRouter";
import { HourlyStatsCronService } from "@/modules/monitoring/cron/HourlyStatsCronService";
import { DailyStatsCronService } from "@/modules/monitoring/cron/DailyStatsCronService";
import { ActivityCountFlushCronService } from "@/modules/monitoring/cron/ActivityCountFlushCronService";
import { ScraperMetricRollupCronService } from "@/modules/monitoring/cron/ScraperMetricRollupCronService";
import { ProcessMetricsCronService } from "@/modules/monitoring/cron/ProcessMetricsCronService";
import { DailyReportSectionI } from "@/shared/common/interfaces/DailyReportSectionI";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { ScraperMetricService } from "@/modules/monitoring/services/ScraperMetricService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { RetentionCleanupCronService } from "@/shared/system/RetentionCleanupCronService";
import { DatabaseBackupCronService } from "@/modules/monitoring/cron/DatabaseBackupCronService";

const RETENTION_DAYS = 30;
const BACKUP_KEEP_COUNT = 7;

export function createMonitoringModule(
  sections: DailyReportSectionI[],
  countryCodeSources: CountryCodeSourceI[]
): AppModule {
  return {
    routers: [
      new ScraperRouter(new ScraperMetricController(new ScraperStatsService(countryCodeSources))),
      new StatsRouter(),
    ],
    // the activity counts live in the memory of the api process
    crons: () => [new ActivityCountFlushCronService(), new ProcessMetricsCronService("api")],
    shutdown: () => new ActivityCountService().flush(),
    workerCrons: () => [
      new HourlyStatsCronService(),
      new DailyStatsCronService(sections),
      new RetentionCleanupCronService("00 30 03 * * *", "activity events", RETENTION_DAYS, new BusinessLogService()),
      new RetentionCleanupCronService("00 45 03 * * *", "scraper metrics", RETENTION_DAYS, new ScraperMetricService()),
      new ScraperMetricRollupCronService(),
      new RetentionCleanupCronService("00 15 04 * * *", "system logs", RETENTION_DAYS, SystemLogService.getInstance()),
      new ProcessMetricsCronService("worker"),
      new DatabaseBackupCronService("00 00 01 * * *", "/backups", BACKUP_KEEP_COUNT),
    ],
  };
}
