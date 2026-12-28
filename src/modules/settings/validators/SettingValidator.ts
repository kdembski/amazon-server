import { HttpError } from "@/shared/http/HttpError";
import { isRecord } from "@/shared/common/helpers/is-record";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";
import {
  CountryOutlierRuleSetting,
  PriceDropRuleSetting,
  SettingKey,
  Settings,
} from "@/modules/settings/types/settings.types";

export const SETTING_KEYS: SettingKey[] = [
  "countryOutlier.minPrices",
  "countryOutlier.dropSinceSentPercent",
  "countryOutlier.ruleGroups",
  "priceDrop.ruleGroups",
  "reports.channelId",
  "dealCheck.commissionPercent",
];

const COUNTRY_OUTLIER_RULE_FIELDS = [
  "channelId",
  "belowMedianPercent",
  "minPln",
  "maxPln",
  "minPrices",
  "dropPercent",
  "dealCheck",
];

const PRICE_DROP_RULE_FIELDS = ["channelId", "dropPercent", "dealCheck"];

const MIN_PRICES = 2;

type Validators = {
  [K in SettingKey]: (path: string, value: unknown, channelIds: number[]) => Settings[K];
};

export class SettingValidator {
  private fields;
  private validators: Validators = {
    "countryOutlier.minPrices": (path, value) => this.validateInteger(path, value, MIN_PRICES),
    "countryOutlier.dropSinceSentPercent": (path, value) => {
      return this.validatePercent(path, value, true);
    },
    "countryOutlier.ruleGroups": (path, value, channelIds) => {
      return this.validateRuleGroups(path, value, (rulePath, rule) => {
        return this.validateCountryOutlierRule(rulePath, rule, channelIds);
      });
    },
    "priceDrop.ruleGroups": (path, value, channelIds) => {
      return this.validateRuleGroups(path, value, (rulePath, rule) => {
        return this.validatePriceDropRule(rulePath, rule, channelIds);
      });
    },
    "reports.channelId": (path, value, channelIds) => {
      return this.validateChannel(path, value, channelIds);
    },
    "dealCheck.commissionPercent": (path, value) => this.validatePercent(path, value, true),
  };

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateKey(key: string): SettingKey {
    if (!SETTING_KEYS.includes(key as SettingKey)) {
      throw new HttpError(400, `Unknown setting "${key}"`);
    }
    return key as SettingKey;
  }

  validate<K extends SettingKey>(key: K, value: unknown, channelIds: number[]): Settings[K] {
    return this.validators[key](`Setting "${key}"`, value, channelIds);
  }

  private validateRuleGroups<T>(
    path: string,
    value: unknown,
    validateRule: (path: string, rule: unknown) => T
  ) {
    if (!Array.isArray(value)) throw new HttpError(400, `${path} must be an array of rule groups`);

    return value.map((group, i) => {
      if (!Array.isArray(group) || !group.length) {
        throw new HttpError(400, `${path}[${i}] must be a non-empty array of rules`);
      }
      return group.map((rule, j) => validateRule(`${path}[${i}][${j}]`, rule));
    });
  }

  private getRuleFields(path: string, rule: unknown, allowed: string[]) {
    if (!isRecord(rule)) {
      throw new HttpError(400, `${path} must be an object`);
    }

    const unknown = Object.keys(rule).find((field) => !allowed.includes(field));
    if (unknown) throw new HttpError(400, `${path} has an unknown field "${unknown}"`);
    return rule;
  }

  private validatePriceDropRule(path: string, rule: unknown, channelIds: number[]): PriceDropRuleSetting {
    const fields = this.getRuleFields(path, rule, PRICE_DROP_RULE_FIELDS);
    const result: PriceDropRuleSetting = {
      channelId: this.validateChannel(`${path}.channelId`, fields.channelId, channelIds),
      dropPercent: this.validatePercent(`${path}.dropPercent`, fields.dropPercent, false),
    };
    if (fields.dealCheck !== undefined) {
      result.dealCheck = this.fields.validateBoolean(fields.dealCheck, `${path}.dealCheck`);
    }
    return result;
  }

  private validateCountryOutlierRule(path: string, rule: unknown, channelIds: number[]) {
    const fields = this.getRuleFields(path, rule, COUNTRY_OUTLIER_RULE_FIELDS);

    const result: CountryOutlierRuleSetting = {
      channelId: this.validateChannel(`${path}.channelId`, fields.channelId, channelIds),
      belowMedianPercent: this.validatePercent(
        `${path}.belowMedianPercent`,
        fields.belowMedianPercent,
        false
      ),
    };

    if (fields.minPln !== undefined) {
      result.minPln = this.validateAmount(`${path}.minPln`, fields.minPln);
    }
    if (fields.maxPln !== undefined) {
      result.maxPln = this.validateAmount(`${path}.maxPln`, fields.maxPln);
      if (result.maxPln <= (result.minPln ?? 0)) {
        throw new HttpError(400, `${path}.maxPln must be greater than minPln and 0`);
      }
    }
    if (fields.dropPercent !== undefined) {
      result.dropPercent = this.validatePercent(`${path}.dropPercent`, fields.dropPercent, false);
    }
    if (fields.minPrices !== undefined) {
      result.minPrices = this.validateInteger(`${path}.minPrices`, fields.minPrices, MIN_PRICES);
    }
    if (fields.dealCheck !== undefined) {
      result.dealCheck = this.fields.validateBoolean(fields.dealCheck, `${path}.dealCheck`);
    }
    return result;
  }

  private validateInteger(path: string, value: unknown, min: number) {
    if (!Number.isInteger(value) || (value as number) < min) {
      throw new HttpError(400, `${path} must be an integer of at least ${min}`);
    }
    return value as number;
  }

  // belowMedianPercent and dropPercent need a drop; the global dropSinceSentPercent may be 0.
  private validatePercent(path: string, value: unknown, allowZero: boolean) {
    const valid =
      typeof value === "number" &&
      (allowZero ? value >= 0 : value > 0) &&
      value <= 100;
    if (!valid) {
      const lowest = allowZero ? "at least 0" : "greater than 0";
      throw new HttpError(400, `${path} must be a number ${lowest} and at most 100`);
    }
    return value;
  }

  private validateAmount(path: string, value: unknown) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new HttpError(400, `${path} must be a number of at least 0`);
    }
    return value;
  }

  private validateChannel(path: string, value: unknown, channelIds: number[]) {
    if (!Number.isInteger(value) || !channelIds.includes(value as number)) {
      throw new HttpError(400, `${path} must be the id of an existing Discord channel`);
    }
    return value as number;
  }
}
