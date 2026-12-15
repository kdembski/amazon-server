import { AppModule } from "@/shared/types/app-module";
import { createCurrencyModule } from "@/modules/currency";
import { createMonitoringModule } from "@/modules/monitoring";
import { createExclusionRulesModule } from "@/modules/exclusion-rules";
import { createMarketResearchModule } from "@/modules/market-research";
import { createOnDemandModule } from "@/modules/on-demand";
import { createAmazonModule } from "@/modules/marketplaces/amazon";
import { createSettingsModule } from "@/modules/settings";

export function createModules(): AppModule[] {
  const currency = createCurrencyModule();
  const marketplaces = [createAmazonModule()];

  return [
    createSettingsModule(),
    currency,
    createMarketResearchModule(),
    createOnDemandModule(),
    createExclusionRulesModule(marketplaces.map((m) => m.exclusionRuleTarget)),
    createMonitoringModule([
      ...marketplaces.map((m) => m.dailyReportSection),
      currency.dailyReportSection,
    ]),
    ...marketplaces,
  ];
}
