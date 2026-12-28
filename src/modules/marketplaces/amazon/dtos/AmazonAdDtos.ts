import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdPriceCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";

export interface AmazonAdCreateDto {
  asin: string;
  name: string;
  image: string;
  categoryName: string;
}

export type AmazonAdBatchPriceDto = Omit<AmazonAdPriceCreateDto, "adId">;

export interface AmazonAdBatchDto {
  prices: { id: number; prices: AmazonAdBatchPriceDto[]; missingRouteIds: number[] }[];
  deleted: number[];
}

export type AmazonAdSelectDto = NonNullable<
  Awaited<ReturnType<AmazonAdRepository["getById"]>>
>;
