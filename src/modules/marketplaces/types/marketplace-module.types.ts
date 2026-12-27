import { AppModule } from "@/shared/system/types/app-module.types";
import { ExclusionRuleTargetI } from "@/modules/exclusion-rules/interfaces/ExclusionRuleTargetI";
import { DailyReportSectionI } from "@/shared/common/interfaces/DailyReportSectionI";

export interface MarketplaceModule extends AppModule {
  exclusionRuleTarget: ExclusionRuleTargetI;
  dailyReportSection: DailyReportSectionI;
}
