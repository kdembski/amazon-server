import { describe, expect, it } from "vitest";
import { ExclusionRuleFingerprintCalculator } from "@/modules/exclusion-rules/services/ExclusionRuleFingerprintCalculator";

const calculator = new ExclusionRuleFingerprintCalculator();
const rule = (value: string, scope: number | null = null, inverted = false) => ({ value, scope, inverted });

describe("ExclusionRuleFingerprintCalculator.calculate", () => {
  it("keeps one sorted text per scope, the rules without a scope under an empty key", () => {
    const rules = [rule("saw", 1), rule("drill", 1, true), rule("bose")];

    expect(calculator.calculate(rules, [1, 2])).toEqual(
      new Map([
        ["1", "active\nfalse\tsaw\ntrue\tdrill"],
        ["", "false\tbose"],
        ["2", "active"],
      ])
    );
  });

  it("does not depend on the order of rules and scopes", () => {
    const rules = [rule("saw", 1), rule("drill", 1), rule("bose")];

    expect(calculator.calculate([...rules].reverse(), [2, 1])).toEqual(calculator.calculate(rules, [1, 2]));
  });
});

describe("ExclusionRuleFingerprintCalculator.getChangedScopes", () => {
  const previous = calculator.calculate([rule("bose"), rule("drill", 1), rule("saw", 10)], [2]);
  const changes = (rules: ReturnType<typeof rule>[], activeScopes = [2]) =>
    calculator.getChangedScopes(previous, calculator.calculate(rules, activeScopes));

  it("is undefined without a previous fingerprint", () => {
    expect(calculator.getChangedScopes(undefined, previous)).toBeUndefined();
  });

  it("is undefined after a change of the rules without a scope", () => {
    expect(changes([rule("sony"), rule("drill", 1), rule("saw", 10)])).toBeUndefined();
  });

  it("is \"new\" when nothing changed", () => {
    expect(changes([rule("bose"), rule("drill", 1), rule("saw", 10)])).toBe("new");
  });

  it("lists the changed, added and removed scopes by number", () => {
    expect(changes([rule("bose"), rule("hammer", 1), rule("axe", 3)])).toEqual([1, 3, 10]);
    expect(changes([rule("bose"), rule("drill", 1), rule("saw", 10)], [])).toEqual([2]);
  });
});
