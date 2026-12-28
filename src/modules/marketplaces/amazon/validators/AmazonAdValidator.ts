import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { isRecord } from "@/shared/common/helpers/is-record";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const MAX_ASIN_LENGTH = 63;
const MAX_NAME_LENGTH = 512;
const MAX_IMAGE_LENGTH = 255;
const MAX_CATEGORY_NAME_LENGTH = 63;

export class AmazonAdValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: AmazonAdCreateDto): AmazonAdCreateDto {
    return {
      asin: this.fields.validateString(dto.asin, "Ad asin", MAX_ASIN_LENGTH),
      name: this.fields.validateString(dto.name, "Ad name", MAX_NAME_LENGTH),
      image: this.fields.validateString(dto.image, "Ad image", MAX_IMAGE_LENGTH),
      categoryName: this.fields.validateString(dto.categoryName, "Ad categoryName", MAX_CATEGORY_NAME_LENGTH),
    };
  }

  // Lengths are not checked, except of the category: the batch insert cuts too long texts
  isStorable(dto: unknown): dto is AmazonAdCreateDto {
    return (
      isRecord(dto) &&
      [dto.asin, dto.name, dto.image, dto.categoryName].every((value) => typeof value === "string" && value.trim()) &&
      (dto.categoryName as string).length <= MAX_CATEGORY_NAME_LENGTH
    );
  }
}
