import { AmazonAdCategoryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdCategoryRepository";

export interface AmazonAdCategoryCreateDto {
  name: string;
}

export interface AmazonAdCategoryUpdateDto {
  name?: string;
  active?: boolean;
}

export type AmazonAdCategorySelectDto =
  Awaited<ReturnType<AmazonAdCategoryRepository["getForScraping"]>>;
