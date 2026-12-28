import { AmazonCountryValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryValidator";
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
  private validator;

  constructor(validator = new AmazonCountryValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: AmazonCountryUpdateDto) {
    return {
      ...this.validator.validateUpdate(dto),
      updatedAt: new Date(),
    };
  }
}
