import { AmazonAdCategoryValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdCategoryValidator";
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
  private validator;

  constructor(validator = new AmazonAdCategoryValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: AmazonAdCategoryCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
