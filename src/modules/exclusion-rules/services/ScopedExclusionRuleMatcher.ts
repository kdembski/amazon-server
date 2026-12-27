import _ from "lodash";
import { ScopedExclusionRule } from "@/modules/exclusion-rules/types/scoped-exclusion-rule.types";
import { ExclusionRuleMatcher } from "@/modules/exclusion-rules/services/ExclusionRuleMatcher";

interface ScopeMatchers {
  excluding: ExclusionRuleMatcher;
  inverted: ExclusionRuleMatcher | null;
}

export class ScopedExclusionRuleMatcher {
  private rules;
  private matchers = new Map<number | null, ScopeMatchers>();

  constructor(rules: ScopedExclusionRule[]) {
    this.rules = rules;
  }

  // A scope with inverted rules keeps only names matching one of them.
  excludes(name: string, scope: number | null) {
    const { excluding, inverted } = this.getMatchers(scope);
    return excluding.excludes(name) || (inverted !== null && !inverted.excludes(name));
  }

  private getMatchers(scope: number | null) {
    const cached = this.matchers.get(scope);
    if (cached) return cached;

    const matchers = this.createMatchers(scope);
    this.matchers.set(scope, matchers);
    return matchers;
  }

  private createMatchers(scope: number | null): ScopeMatchers {
    const [inverted, excluding] = _.partition(this.rules, "inverted");
    const scopeInverted = inverted.filter((rule) => rule.scope === scope);
    const scopeExcluding = excluding.filter((rule) => rule.scope === null || rule.scope === scope);
    return {
      excluding: new ExclusionRuleMatcher(scopeExcluding.map(({ rule }) => rule)),
      inverted: scopeInverted.length ? new ExclusionRuleMatcher(scopeInverted.map(({ rule }) => rule)) : null,
    };
  }
}
