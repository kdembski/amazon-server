import { AmazonAdCategoryUpdateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdCategoryDtos";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonAdCategoryUpdateMapper
  implements
    ToUpdateInputMapperI<
      AmazonAdCategoryUpdateDto,
      Prisma.AmazonAdCategoryUpdateInput
    >
{
  toUpdateInput(dto: AmazonAdCategoryUpdateDto) {
    return {
      name: dto.name,
      updatedAt: new Date(),
    };
  }
}
