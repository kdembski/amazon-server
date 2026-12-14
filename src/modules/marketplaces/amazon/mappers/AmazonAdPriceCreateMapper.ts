import { AmazonAdPriceCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { ToCreateInputMapperI } from "@/shared/crud/interfaces/CRUDMapper";
import { Prisma } from "@prisma/client";

export class AmazonAdPriceCreateMapper
  implements
    ToCreateInputMapperI<
      AmazonAdPriceCreateDto,
      Prisma.AmazonAdPriceCreateInput
    >
{
  toCreateInput(dto: AmazonAdPriceCreateDto) {
    return {
      value: dto.value,
      shippedByAmazon: dto.shippedByAmazon === true,
      country: {
        connect: { countryId: dto.countryId },
      },
      ad: {
        connect: { id: dto.adId },
      },
      createdAt: this.getCreatedAt(),
    };
  }

  toCreateManyInput(dto: AmazonAdPriceCreateDto): Prisma.AmazonAdPriceCreateManyInput {
    return {
      value: dto.value,
      shippedByAmazon: dto.shippedByAmazon === true,
      countryId: dto.countryId,
      adId: dto.adId,
      createdAt: this.getCreatedAt(),
    };
  }

  // TIMESTAMP(2) rounds milliseconds; a key with them would not find the row Prisma reads back after an insert
  private getCreatedAt() {
    return new Date(Math.floor(Date.now() / 10) * 10);
  }
}
