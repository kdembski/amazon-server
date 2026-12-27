import { AmazonAdCategoryCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdCategoryDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonAdCategoryCreateMapper
  implements
    ToCreateInputMapperI<
      AmazonAdCategoryCreateDto,
      Prisma.AmazonAdCategoryCreateInput
    >
{
  toCreateInput(dto: AmazonAdCategoryCreateDto) {
    return {
      name: dto.name,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
