import { CurrencyValidator } from "@/modules/currency/validators/CurrencyValidator";
import { CurrencyCreateDto } from "@/modules/currency/dtos/CurrencyDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyCreateMapper
  implements
    ToCreateInputMapperI<CurrencyCreateDto, Prisma.CurrencyCreateInput>
{
  private validator;

  constructor(validator = new CurrencyValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: CurrencyCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
