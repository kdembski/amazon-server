import { AmazonCountryValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryValidator";
import { AmazonCountryCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonCountryDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonCountryCreateMapper
  implements
    ToCreateInputMapperI<
      AmazonCountryCreateDto,
      Prisma.AmazonCountryUncheckedCreateInput
    >
{
  private validator;

  constructor(validator = new AmazonCountryValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: AmazonCountryCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
