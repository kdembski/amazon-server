import { CurrencyExchangeRateValidator } from "@/modules/currency/validators/CurrencyExchangeRateValidator";
import { CurrencyExchangeRateUpdateDto } from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyExchangeRateUpdateMapper
  implements
    ToUpdateInputMapperI<
      CurrencyExchangeRateUpdateDto,
      Prisma.CurrencyExchangeRateUpdateInput
    >
{
  private validator;

  constructor(validator = new CurrencyExchangeRateValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: CurrencyExchangeRateUpdateDto) {
    return {
      ...this.validator.validateUpdate(dto),
      updatedAt: new Date(),
    };
  }
}
