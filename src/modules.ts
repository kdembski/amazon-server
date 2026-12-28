import { AppModule } from "@/shared/system/types/app-module.types";
import { createCurrencyModule } from "@/modules/currency";
import { createMonitoringModule } from "@/modules/monitoring";
import { createExclusionRulesModule } from "@/modules/exclusion-rules";
import { createOnDemandModule } from "@/modules/on-demand";
import { createAmazonModule } from "@/modules/marketplaces/amazon";
import { createSettingsModule } from "@/modules/settings";

export function createModules(): AppModule[] {
  const currency = createCurrencyModule();
  const marketplaces = [createAmazonModule()];

  return [
    createSettingsModule(),
    currency,
    createOnDemandModule(),
    createExclusionRulesModule(marketplaces.map((marketplace) => marketplace.exclusionRuleTarget)),
    createMonitoringModule(
      [...marketplaces.map((marketplace) => marketplace.dailyReportSection), currency.dailyReportSection],
      marketplaces.map((marketplace) => marketplace.countryCodeSource)
    ),
    ...marketplaces,
  ];
}
