import { ExclusionRuleTargetI } from "@/modules/exclusion-rules/interfaces/ExclusionRuleTargetI";
import { ExclusionRuleFingerprintRepository } from "@/modules/exclusion-rules/repositories/ExclusionRuleFingerprintRepository";
import {
  ExclusionRuleMatchResult,
  ExclusionRuleRow,
  IsExcluded,
} from "@/modules/exclusion-rules/types/exclusion-rule-match.types";
import { ScopedExclusionRule } from "@/modules/exclusion-rules/types/scoped-exclusion-rule.types";
import { ExclusionRuleParser } from "@/modules/exclusion-rules/services/ExclusionRuleParser";
import { ScopedExclusionRuleMatcher } from "@/modules/exclusion-rules/services/ScopedExclusionRuleMatcher";
import { ExclusionRuleFingerprintCalculator } from "@/modules/exclusion-rules/services/ExclusionRuleFingerprintCalculator";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

export class ExclusionRuleMatchService {
  private targets;
  private parser;
  private logger;
  private fingerprintRepository;
  private fingerprintCalculator;
  private fingerprints = new Map<ExclusionRuleTargetI, Map<string, string>>();
  // V8 drops the compiled regexes of discarded matchers, recompiling them blocks the event loop for seconds
  private matchers = new Map<ExclusionRuleTargetI, IsExcluded>();
  private isRunning = false;

  constructor(
    targets: ExclusionRuleTargetI[],
    parser = new ExclusionRuleParser(),
    logger = SystemLogService.getInstance(),
    fingerprintRepository = new ExclusionRuleFingerprintRepository(),
    fingerprintCalculator = new ExclusionRuleFingerprintCalculator()
  ) {
    this.targets = targets;
    this.parser = parser;
    this.logger = logger;
    this.fingerprintRepository = fingerprintRepository;
    this.fingerprintCalculator = fingerprintCalculator;
  }

  // Rematches the scopes whose rules or active flag differ from the last successful run (kept across restarts),
  // every ad when a rule without a scope changed, otherwise only the ads that were never checked.
  async sync() {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      for (const target of this.targets) {
        await this.syncTarget(target).catch((error) => {
          this.logger.error(
            "ExclusionRuleMatchService",
            `Exclusion rule matching of ${target.constructor.name} failed`,
            { error, target: target.constructor.name }
          );
        });
      }
    } finally {
      this.isRunning = false;
    }
  }

  private async syncTarget(target: ExclusionRuleTargetI) {
    const exclusionRules = await target.getExclusionRules();
    const activeScopes = await target.getActiveScopes();
    const fingerprint = this.fingerprintCalculator.calculate(exclusionRules, activeScopes);
    const previous = await this.getPreviousFingerprint(target);
    const only = this.fingerprintCalculator.getChangedScopes(previous, fingerprint);
    const startedAt = Date.now();

    const cached = only === "new" ? this.matchers.get(target) : undefined;
    const isExcluded = cached ?? this.createIsExcluded(exclusionRules, activeScopes);

    const result = await target.matchExclusionRules(isExcluded, only);
    this.fingerprints.set(target, fingerprint);
    this.matchers.set(target, isExcluded);

    if (only !== "new") {
      await this.storeFingerprint(target, fingerprint);
      this.logRematch(target, {
        rules: exclusionRules.length,
        activeScopes,
        scopes: only ?? null,
        ...result,
        durationMs: Date.now() - startedAt,
      });
    }
  }

  // The fingerprint of the last run in this process, otherwise the stored one
  private async getPreviousFingerprint(target: ExclusionRuleTargetI) {
    return this.fingerprints.get(target) ?? (await this.getStoredFingerprint(target));
  }

  // An ad of an inactive scope is excluded without matching its name
  private createIsExcluded(rules: ExclusionRuleRow[], activeScopes: number[]): IsExcluded {
    const active = new Set(activeScopes);
    const matcher = new ScopedExclusionRuleMatcher(this.parseExclusionRules(rules));
    return (name, scope) => {
      return (scope !== null && !active.has(scope)) || matcher.excludes(name, scope);
    };
  }

  private logRematch(
    target: ExclusionRuleTargetI,
    context: ExclusionRuleMatchResult & {
      rules: number;
      activeScopes: number[];
      scopes: number[] | null;
      durationMs: number;
    }
  ) {
    const { rules, excluded, included } = context;
    this.logger.info(
      "ExclusionRuleMatchService",
      `${rules} exclusion rules excluded ${excluded} and included ${included} ads`,
      { target: target.constructor.name, ...context }
    );
  }

  // Without a stored fingerprint every ad is rematched
  private async getStoredFingerprint(target: ExclusionRuleTargetI) {
    try {
      return await this.fingerprintRepository.getByMarketplace(target.marketplace);
    } catch (error) {
      this.logger.warn(
        "ExclusionRuleMatchService",
        `Reading the exclusion rule fingerprint of ${target.marketplace} failed`,
        { error, marketplace: target.marketplace }
      );
      return undefined;
    }
  }

  private async storeFingerprint(
    target: ExclusionRuleTargetI,
    fingerprint: Map<string, string>
  ) {
    try {
      await this.fingerprintRepository.set(target.marketplace, fingerprint);
    } catch (error) {
      this.logger.error(
        "ExclusionRuleMatchService",
        `Storing the exclusion rule fingerprint of ${target.marketplace} failed`,
        { error, marketplace: target.marketplace }
      );
    }
  }

  private parseExclusionRules(rules: ExclusionRuleRow[]): ScopedExclusionRule[] {
    return rules.flatMap(({ value, scope, inverted }) => {
      try {
        return [{ rule: this.parser.parse(value), scope, inverted }];
      } catch (error) {
        this.logger.warn(
          "ExclusionRuleMatchService",
          `Skipped exclusion rule ${value}`,
          { value, scope, error }
        );
        return [];
      }
    });
  }
}
