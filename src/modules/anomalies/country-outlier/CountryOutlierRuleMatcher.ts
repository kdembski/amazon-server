import _ from "lodash";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { CountryOutlierEvaluator } from "@/modules/anomalies/country-outlier/CountryOutlierEvaluator";
import { getRuleChannels } from "@/modules/anomalies/shared/helpers/rule-channels";
import { RuleChannel } from "@/modules/anomalies/shared/types/rule-channel.types";
import { SettingService } from "@/modules/settings/services/SettingService";
import { CountryOutlierRuleSetting } from "@/modules/settings/types/settings.types";

export class CountryOutlierRuleMatcher {
  private settingService;
  private evaluator;

  constructor(
    settingService = new SettingService(),
    evaluator = new CountryOutlierEvaluator()
  ) {
    this.settingService = settingService;
    this.evaluator = evaluator;
  }

  // Each group reports at most one rule: the first one that matches.
  async getChannels(prices: ListingPrice[], history: ListingPrice[]): Promise<RuleChannel[]> {
    if (!this.evaluator.isReportable(prices)) return [];

    const [groups, minPrices] = await Promise.all([
      this.settingService.get("countryOutlier.ruleGroups"),
      this.settingService.get("countryOutlier.minPrices"),
    ]);
    if (!groups || minPrices === undefined) return [];

    const matches = groups.map((group) => {
      return group.find((rule) => this.isMatching(rule, minPrices, prices, history));
    });
    return getRuleChannels(_.compact(matches));
  }

  // `prices` are the PLN prices of all countries, cheapest first; `history` is [newest, lowestOlder?] of the
  // cheapest country in its own currency.
  private isMatching(
    rule: CountryOutlierRuleSetting,
    minPrices: number,
    prices: ListingPrice[],
    history: ListingPrice[]
  ) {
    const { belowMedianPercent, minPln, maxPln, dropPercent } = rule;
    return (
      prices.length >= Math.max(minPrices, rule.minPrices ?? 0) &&
      this.evaluator.isBelowMedian(prices, belowMedianPercent) &&
      this.evaluator.isInRange(prices, minPln, maxPln) &&
      (dropPercent === undefined || this.evaluator.isBelowLowestOlder(history, dropPercent))
    );
  }
}
