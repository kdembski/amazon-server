import { CurrencyCreateDto, CurrencyUpdateDto } from "@/modules/currency/dtos/CurrencyDtos";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

const MAX_LENGTH = 63;

export class CurrencyValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: CurrencyCreateDto): CurrencyCreateDto {
    return {
      name: this.validateText(dto.name, "name"),
      code: this.validateText(dto.code, "code"),
      symbol: this.validateText(dto.symbol, "symbol"),
    };
  }

  validateUpdate(dto: CurrencyUpdateDto): CurrencyUpdateDto {
    return {
      name: validateOptional(dto.name, (name) => this.validateText(name, "name")),
      code: validateOptional(dto.code, (code) => this.validateText(code, "code")),
      symbol: validateOptional(dto.symbol, (symbol) => this.validateText(symbol, "symbol")),
    };
  }

  private validateText(value: unknown, field: string) {
    return this.fields.validateString(value, `Currency ${field}`, MAX_LENGTH);
  }
}
