import _ from "lodash";
import { getRuleChannels } from "@/modules/anomalies/shared/helpers/rule-channels";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AnomalyEvaluator } from "@/modules/anomalies/shared/AnomalyEvaluator";
import { SettingService } from "@/modules/settings/services/SettingService";
import { PriceDropRuleSetting } from "@/modules/settings/types/settings.types";

export class PriceDropRuleMatcher {
  private settingService;
  private evaluator;

  constructor(settingService = new SettingService(), evaluator = new AnomalyEvaluator()) {
    this.settingService = settingService;
    this.evaluator = evaluator;
  }

  // Each group takes its first matching rule per country; returns the countries that matched any rule
  // and the distinct channels of the matched rules, each with dealCheck of its first matched rule.
  async getMatches(countryPrices: ListingPrice[][]) {
    const reportable = countryPrices.filter((prices) => this.evaluator.isReportable(prices));
    if (!reportable.length) return { countryPrices: [], channels: [] };

    const groups = (await this.settingService.get("priceDrop.ruleGroups")) ?? [];
    const matches = reportable
      .map((prices) => ({ prices, rules: this.getMatchingRules(groups, prices) }))
      .filter(({ rules }) => rules.length);

    return {
      countryPrices: matches.map(({ prices }) => prices),
      channels: getRuleChannels(matches.flatMap(({ rules }) => rules)),
    };
  }

  private getMatchingRules(groups: PriceDropRuleSetting[][], prices: ListingPrice[]) {
    const matches = groups.map((group) => {
      return group.find(({ dropPercent }) => this.evaluator.isBelowLowestOlder(prices, dropPercent));
    });
    return _.compact(matches);
  }
}
