import { CurrencyExchangeRateCreateDto } from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyExchangeRateCreateMapper
  implements
    ToCreateInputMapperI<
      CurrencyExchangeRateCreateDto,
      Prisma.CurrencyExchangeRateCreateInput
    >
{
  toCreateInput(dto: CurrencyExchangeRateCreateDto) {
    return {
      value: dto.value,
      source: { connect: { id: dto.sourceId } },
      target: { connect: { id: dto.targetId } },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
