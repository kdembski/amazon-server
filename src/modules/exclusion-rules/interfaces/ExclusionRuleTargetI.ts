import { Marketplace } from "@prisma/client";
import {
  ExclusionRuleMatchFilter,
  ExclusionRuleMatchResult,
  ExclusionRuleRow,
  IsExcluded,
} from "@/modules/exclusion-rules/types/exclusion-rule-match.types";

export interface ExclusionRuleTargetI {
  readonly marketplace: Marketplace;
  getExclusionRules(): Promise<ExclusionRuleRow[]>;
  getActiveScopes(): Promise<number[]>;
  // Without `only` every ad is matched
  matchExclusionRules(isExcluded: IsExcluded, only?: ExclusionRuleMatchFilter): Promise<ExclusionRuleMatchResult>;
}
