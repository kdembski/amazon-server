import { Prisma } from "@prisma/client";

// A row of AmazonAdPriceRepository.getLatestByAds; MySQL returns `shippedByAmazon` of a raw query as 0/1
export interface AmazonAdLatestPriceRow {
  adId: number;
  countryId: number;
  value: Prisma.Decimal;
  shippedByAmazon: number | boolean;
  createdAt: Date;
}
