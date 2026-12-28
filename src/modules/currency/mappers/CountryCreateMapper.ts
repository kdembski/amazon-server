import { CountryValidator } from "@/modules/currency/validators/CountryValidator";
import { CountryCreateDto } from "@/modules/currency/dtos/CountryDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class CountryCreateMapper
  implements ToCreateInputMapperI<CountryCreateDto, Prisma.CountryUncheckedCreateInput>
{
  private validator;

  constructor(validator = new CountryValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: CountryCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
