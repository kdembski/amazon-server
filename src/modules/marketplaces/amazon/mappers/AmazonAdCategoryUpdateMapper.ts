import { AmazonAdCategoryValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdCategoryValidator";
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
  private validator;

  constructor(validator = new AmazonAdCategoryValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: AmazonAdCategoryUpdateDto) {
    return {
      ...this.validator.validateUpdate(dto),
      updatedAt: new Date(),
    };
  }
}
