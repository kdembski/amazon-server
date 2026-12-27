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
  toUpdateInput(dto: CurrencyExchangeRateUpdateDto) {
    return {
      value: dto.value,
      updatedAt: new Date(),
    };
  }
}
