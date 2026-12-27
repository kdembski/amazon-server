import { CurrencyCreateDto } from "@/modules/currency/dtos/CurrencyDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class CurrencyCreateMapper
  implements
    ToCreateInputMapperI<CurrencyCreateDto, Prisma.CurrencyCreateInput>
{
  toCreateInput(dto: CurrencyCreateDto) {
    return {
      name: dto.name,
      code: dto.code,
      symbol: dto.symbol,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
