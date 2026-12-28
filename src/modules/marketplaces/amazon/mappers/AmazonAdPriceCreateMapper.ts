import { AmazonAdPriceCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { Prisma } from "@prisma/client";

const TIMESTAMP_PRECISION_MS = 10;

export class AmazonAdPriceCreateMapper {
  toCreateManyInput(dto: AmazonAdPriceCreateDto): Prisma.AmazonAdPriceCreateManyInput {
    const createdAt = this.getTimestamp();

    return {
      value: dto.value,
      shippedByAmazon: dto.shippedByAmazon === true,
      countryId: dto.countryId,
      adId: dto.adId,
      createdAt,
      lastSeenAt: createdAt,
    };
  }

  // TIMESTAMP(2) rounds milliseconds; a key with them would not find the row Prisma reads back after an insert
  getTimestamp() {
    return new Date(Math.floor(Date.now() / TIMESTAMP_PRECISION_MS) * TIMESTAMP_PRECISION_MS);
  }
}
