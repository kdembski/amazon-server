import { AmazonAdPriceCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonAdPriceCreateMapper
  implements
    ToCreateInputMapperI<
      AmazonAdPriceCreateDto,
      Prisma.AmazonAdPriceCreateInput
    >
{
  toCreateInput(dto: AmazonAdPriceCreateDto) {
    const createdAt = this.getTimestamp();
    return {
      value: dto.value,
      shippedByAmazon: dto.shippedByAmazon === true,
      country: {
        connect: { countryId: dto.countryId },
      },
      ad: {
        connect: { id: dto.adId },
      },
      createdAt,
      lastSeenAt: createdAt,
    };
  }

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
    return new Date(Math.floor(Date.now() / 10) * 10);
  }
}
