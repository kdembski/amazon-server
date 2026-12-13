import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";
import { Prisma } from "@prisma/client";

export interface AmazonAdPriceCreateDto {
  value: number;
  adId: number;
  countryId: number;
  shippedByAmazon?: boolean;
}

export type AmazonAdPriceSelectDto = NonNullable<
  Awaited<ReturnType<AmazonAdPriceRepository["getById"]>>
>;
