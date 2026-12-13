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
      amazonDispatch: dto.amazonDispatch === true,
      country: {
        connect: { countryId: dto.countryId },
      },
      ad: {
        connect: { id: dto.adId },
      },
      createdAt: new Date(Date.now()),
    };
  }

  toCreateManyInput(dto: AmazonAdPriceCreateDto): Prisma.AmazonAdPriceCreateManyInput {
    return {
      value: dto.value,
      amazonDispatch: dto.amazonDispatch === true,
      countryId: dto.countryId,
      adId: dto.adId,
      createdAt: new Date(Date.now()),
    };
  }
}
