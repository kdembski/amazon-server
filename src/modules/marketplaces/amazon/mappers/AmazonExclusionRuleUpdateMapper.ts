import { AmazonExclusionRuleUpdateDto } from "@/modules/marketplaces/amazon/dtos/AmazonExclusionRuleDtos";
import { ExclusionRuleValidator } from "@/modules/exclusion-rules/validators/ExclusionRuleValidator";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { ToUpdateInputMapperI } from "@/shared/common/interfaces/ToUpdateInputMapperI";
import { Prisma } from "@prisma/client";

export class AmazonExclusionRuleUpdateMapper
  implements
    ToUpdateInputMapperI<
      AmazonExclusionRuleUpdateDto,
      Prisma.AmazonExclusionRuleUncheckedUpdateInput
    >
{
  private validator;

  constructor(validator = new ExclusionRuleValidator()) {
    this.validator = validator;
  }

  toUpdateInput(dto: AmazonExclusionRuleUpdateDto) {
    const categoryId = this.validator.validateScope(dto.categoryId);
    return {
      value: validateOptional(dto.value, (value) => this.validator.validate(value)),
      categoryId,
      inverted: this.validator.validateInverted(dto.inverted, categoryId),
    };
  }
}
