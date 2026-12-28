import { HttpError } from "@/shared/http/HttpError";
import { isId } from "@/shared/http/helpers/is-id";

// Checks single fields of a request body; `field` names the value in the error
export class FieldValidator {
  validateString(value: unknown, field: string, maxLength: number) {
    if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
      throw new HttpError(400, `${field} must be a non-empty string of at most ${maxLength} characters`);
    }
    return value;
  }

  validateId(value: unknown, field: string) {
    if (!isId(value)) throw new HttpError(400, `${field} ${JSON.stringify(value)} must be a positive integer`);
    return value;
  }

  validateBoolean(value: unknown, field: string) {
    if (typeof value !== "boolean") throw new HttpError(400, `${field} must be a boolean`);
    return value;
  }
}
