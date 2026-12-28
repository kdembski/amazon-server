import { CountryCreateDto, CountryUpdateDto } from "@/modules/currency/dtos/CountryDtos";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const MAX_LENGTH = 63;

export class CountryValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: CountryCreateDto): CountryCreateDto {
    return {
      name: this.validateName(dto.name),
      code: this.validateCode(dto.code),
      currencyId: this.validateCurrencyId(dto.currencyId),
    };
  }

  validateUpdate(dto: CountryUpdateDto): CountryUpdateDto {
    return {
      name: validateOptional(dto.name, (name) => this.validateName(name)),
      code: validateOptional(dto.code, (code) => this.validateCode(code)),
      currencyId: validateOptional(dto.currencyId, (id) => this.validateCurrencyId(id)),
    };
  }

  private validateName(name: unknown) {
    return this.fields.validateString(name, "Country name", MAX_LENGTH);
  }

  private validateCode(code: unknown) {
    return this.fields.validateString(code, "Country code", MAX_LENGTH);
  }

  private validateCurrencyId(currencyId: unknown) {
    return this.fields.validateId(currencyId, "Country currencyId");
  }
}
