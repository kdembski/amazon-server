import { AmazonCountryUpdateDto } from "@/modules/marketplaces/amazon/dtos/AmazonCountryDtos";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonCountryUpdateMapper
  implements
    ToUpdateInputMapperI<
      AmazonCountryUpdateDto,
      Prisma.AmazonCountryUncheckedUpdateInput
    >
{
  toUpdateInput(dto: AmazonCountryUpdateDto) {
    return {
      tld: dto.tld,
      scraped: dto.scraped,
      active: dto.active,
      updatedAt: new Date(),
    };
  }
}
