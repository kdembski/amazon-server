import _ from "lodash";
import { getRuleChannels } from "@/modules/anomalies/helpers/rule-channels";
import { ListingPrice } from "@/modules/anomalies/types/listing-price.types";
import { PriceDropEvaluator } from "@/modules/anomalies/price-drop/PriceDropEvaluator";
import { SettingService } from "@/modules/settings/services/SettingService";
import { PriceDropRuleSetting } from "@/modules/settings/types/settings.types";

export class PriceDropRuleMatcher {
  private settingService;
  private evaluator;

  constructor(settingService = new SettingService(), evaluator = new PriceDropEvaluator()) {
    this.settingService = settingService;
    this.evaluator = evaluator;
  }

  // Each group takes its first matching rule per country; returns the countries that matched any rule
  // and the distinct channels of the matched rules, each with dealCheck of its first matched rule.
  async getMatches(countryPrices: ListingPrice[][]) {
    const groups = (await this.settingService.get("priceDrop.ruleGroups")) ?? [];
    const matches = countryPrices
      .map((prices) => ({ prices, rules: this.getMatchingRules(groups, prices) }))
      .filter(({ rules }) => rules.length);

    return {
      countryPrices: matches.map(({ prices }) => prices),
      channels: getRuleChannels(matches.flatMap(({ rules }) => rules)),
    };
  }

  private getMatchingRules(groups: PriceDropRuleSetting[][], prices: ListingPrice[]) {
    const matches = groups.map((group) => {
      return group.find(({ dropPercent }) => this.evaluator.isOverPercentageDifference(prices, dropPercent));
    });
    return _.compact(matches);
  }
}
