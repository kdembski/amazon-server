export interface ExclusionRuleRow {
  value: string;
  scope: number | null;
  inverted: boolean;
}

export type IsExcluded = (name: string, scope: number | null) => boolean;

// "new" = ads never checked, scope ids = every ad of these scopes
export type ExclusionRuleMatchFilter = "new" | number[];

export interface ExclusionRuleMatchResult {
  excluded: number;
  included: number;
  scanned: number;
}
