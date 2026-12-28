import { AmazonCountryRouteUpdateDto } from "@/modules/marketplaces/amazon/dtos/AmazonCountryRouteDtos";
import { AmazonCountryRouteValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryRouteValidator";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonCountryRouteUpdateMapper
  implements
    ToUpdateInputMapperI<
      AmazonCountryRouteUpdateDto,
      Prisma.AmazonCountryRouteUncheckedUpdateInput
    >
{
  private validator;

  constructor(validator = new AmazonCountryRouteValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: AmazonCountryRouteUpdateDto) {
    return {
      priority: validateOptional(dto.priority, (value) => this.validator.validatePriority(value)),
      proxyType: validateOptional(dto.proxyType, (value) => this.validator.validateProxyType(value)),
      pdpSource: validateOptional(dto.pdpSource, (value) => this.validator.validatePdpSource(value)),
      maxAttempts: validateOptional(dto.maxAttempts, (value) => this.validator.validateMaxAttempts(value)),
      updatedAt: new Date(),
    };
  }
}
