import { AmazonCountryRouteCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonCountryRouteDtos";
import { AmazonCountryRouteValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryRouteValidator";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonCountryRouteCreateMapper
  implements
    ToCreateInputMapperI<
      AmazonCountryRouteCreateDto,
      Prisma.AmazonCountryRouteUncheckedCreateInput
    >
{
  private validator;

  constructor(validator = new AmazonCountryRouteValidator()) {
    this.validator = validator;
  }

  toCreateInput(dto: AmazonCountryRouteCreateDto) {
    return {
      ...this.validator.validateCreate(dto),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
