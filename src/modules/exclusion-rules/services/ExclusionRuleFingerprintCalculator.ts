import {
  ExclusionRuleMatchFilter,
  ExclusionRuleRow,
} from "@/modules/exclusion-rules/types/exclusion-rule-match.types";

export class ExclusionRuleFingerprintCalculator {
  // One fingerprint per scope; the key "" holds the rules without a scope
  calculate(rules: ExclusionRuleRow[], activeScopes: number[]) {
    const lines = new Map<string, string[]>();
    const add = (key: string, line: string) => {
      lines.set(key, [...(lines.get(key) ?? []), line]);
    };

    rules.forEach((rule) => add(String(rule.scope ?? ""), `${rule.inverted}\t${rule.value}`));
    activeScopes.forEach((scope) => add(String(scope), "active"));

    return new Map([...lines].map(([key, values]) => [key, values.sort().join("\n")]));
  }

  getChangedScopes(
    previous: Map<string, string> | undefined,
    current: Map<string, string>
  ): ExclusionRuleMatchFilter | undefined {
    if (!previous || previous.get("") !== current.get("")) return undefined;

    const keys = new Set([...previous.keys(), ...current.keys()]);
    const changed = [...keys]
      .filter((key) => previous.get(key) !== current.get(key))
      .map(Number)
      .sort((a, b) => a - b);

    return changed.length ? changed : "new";
  }
}
