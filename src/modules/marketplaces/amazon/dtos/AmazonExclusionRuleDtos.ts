export interface AmazonExclusionRuleCreateDto {
  value: string;
  categoryId?: number | null;
  inverted?: boolean;
}

export interface AmazonExclusionRuleUpdateDto {
  value?: string;
  categoryId?: number | null;
  inverted?: boolean;
}

export interface AmazonExclusionRuleBatchDto {
  create?: AmazonExclusionRuleCreateDto[];
  update?: (AmazonExclusionRuleUpdateDto & { id: number })[];
  delete?: number[];
}
