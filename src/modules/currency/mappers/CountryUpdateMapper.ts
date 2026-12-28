import { CountryValidator } from "@/modules/currency/validators/CountryValidator";
import { CountryUpdateDto } from "@/modules/currency/dtos/CountryDtos";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class CountryUpdateMapper
  implements ToUpdateInputMapperI<CountryUpdateDto, Prisma.CountryUncheckedUpdateInput>
{
  private validator;

  constructor(validator = new CountryValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: CountryUpdateDto) {
    return {
      ...this.validator.validateUpdate(dto),
      updatedAt: new Date(),
    };
  }
}
