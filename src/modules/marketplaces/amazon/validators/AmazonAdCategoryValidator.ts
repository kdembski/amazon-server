import {
  AmazonAdCategoryCreateDto,
  AmazonAdCategoryUpdateDto,
} from "@/modules/marketplaces/amazon/dtos/AmazonAdCategoryDtos";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const MAX_NAME_LENGTH = 63;

export class AmazonAdCategoryValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: AmazonAdCategoryCreateDto): AmazonAdCategoryCreateDto {
    return { name: this.validateName(dto.name) };
  }

  validateUpdate(dto: AmazonAdCategoryUpdateDto): AmazonAdCategoryUpdateDto {
    return {
      name: validateOptional(dto.name, (name) => this.validateName(name)),
      active: validateOptional(dto.active, (active) => this.fields.validateBoolean(active, "Category active")),
    };
  }

  private validateName(name: unknown) {
    return this.fields.validateString(name, "Category name", MAX_NAME_LENGTH);
  }
}
