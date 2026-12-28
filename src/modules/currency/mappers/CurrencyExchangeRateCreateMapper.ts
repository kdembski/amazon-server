import { CurrencyExchangeRateValidator } from "@/modules/currency/validators/CurrencyExchangeRateValidator";
import { CurrencyExchangeRateCreateDto } from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyExchangeRateCreateMapper
  implements
    ToCreateInputMapperI<
      CurrencyExchangeRateCreateDto,
      Prisma.CurrencyExchangeRateUncheckedCreateInput
    >
{
  private validator;

  constructor(validator = new CurrencyExchangeRateValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: CurrencyExchangeRateCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
