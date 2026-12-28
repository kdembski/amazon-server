import {
  AmazonCountryCreateDto,
  AmazonCountryUpdateDto,
} from "@/modules/marketplaces/amazon/dtos/AmazonCountryDtos";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const MAX_TLD_LENGTH = 15;

export class AmazonCountryValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: AmazonCountryCreateDto): AmazonCountryCreateDto {
    return {
      countryId: this.fields.validateId(dto.countryId, "Amazon country countryId"),
      tld: this.validateTld(dto.tld),
      scraped: this.validateScraped(dto.scraped),
      active: this.validateActive(dto.active),
    };
  }

  validateUpdate(dto: AmazonCountryUpdateDto): AmazonCountryUpdateDto {
    return {
      tld: validateOptional(dto.tld, (tld) => this.validateTld(tld)),
      scraped: validateOptional(dto.scraped, (scraped) => this.validateScraped(scraped)),
      active: validateOptional(dto.active, (active) => this.validateActive(active)),
    };
  }

  private validateTld(tld: unknown) {
    return this.fields.validateString(tld, "Amazon country tld", MAX_TLD_LENGTH);
  }

  private validateScraped(scraped: unknown) {
    return this.fields.validateBoolean(scraped, "Amazon country scraped");
  }

  private validateActive(active: unknown) {
    return this.fields.validateBoolean(active, "Amazon country active");
  }
}
