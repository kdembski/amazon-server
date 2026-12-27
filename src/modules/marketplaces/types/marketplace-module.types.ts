import { AppModule } from "@/shared/types/app-module.types";
import { ExclusionRuleTargetI } from "@/modules/exclusion-rules/interfaces/ExclusionRuleTargetI";
import { DailyReportSectionI } from "@/modules/monitoring/interfaces/DailyReportSectionI";

export interface MarketplaceModule extends AppModule {
  exclusionRuleTarget: ExclusionRuleTargetI;
  dailyReportSection: DailyReportSectionI;
}
