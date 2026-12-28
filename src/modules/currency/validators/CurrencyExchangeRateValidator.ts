import {
  CurrencyExchangeRateCreateDto,
  CurrencyExchangeRateUpdateDto,
} from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { HttpError } from "@/shared/http/HttpError";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

// The column is Decimal(12, 6)
const MAX_VALUE = 999_999;

export class CurrencyExchangeRateValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validateCreate(dto: CurrencyExchangeRateCreateDto): CurrencyExchangeRateCreateDto {
    return {
      value: this.validateValue(dto.value),
      sourceId: this.fields.validateId(dto.sourceId, "Exchange rate sourceId"),
      targetId: this.fields.validateId(dto.targetId, "Exchange rate targetId"),
    };
  }

  validateUpdate(dto: CurrencyExchangeRateUpdateDto): CurrencyExchangeRateUpdateDto {
    return { value: this.validateValue(dto.value) };
  }

  private validateValue(value: unknown) {
    if (typeof value !== "number" || !(value > 0 && value <= MAX_VALUE)) {
      throw new HttpError(400, `Exchange rate value must be a number above 0 and at most ${MAX_VALUE}`);
    }
    return value;
  }
}
