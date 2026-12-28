import { CurrencyValidator } from "@/modules/currency/validators/CurrencyValidator";
import { CurrencyUpdateDto } from "@/modules/currency/dtos/CurrencyDtos";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyUpdateMapper
  implements
    ToUpdateInputMapperI<CurrencyUpdateDto, Prisma.CurrencyUpdateInput>
{
  private validator;

  constructor(validator = new CurrencyValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: CurrencyUpdateDto) {
    return {
      ...this.validator.validateUpdate(dto),
      updatedAt: new Date(),
    };
  }
}
