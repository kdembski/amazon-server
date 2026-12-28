import { isRecord } from "@/shared/common/helpers/is-record";
import { HttpError } from "@/shared/http/HttpError";
import { FieldValidator } from "@/shared/http/validators/FieldValidator";

export class ExclusionRuleBatchValidator {
  private fields;

  constructor(fields = new FieldValidator()) {
    this.fields = fields;
  }

  validate<T extends object>(batch: T) {
    if (!isRecord(batch)) {
      throw new HttpError(400, "Exclusion rule batch must be an object");
    }
    return batch;
  }

  validateList<T>(items: T[] | undefined, name: string) {
    if (items === undefined) return [];
    if (!Array.isArray(items)) {
      throw new HttpError(400, `Exclusion rule batch "${name}" must be an array`);
    }
    return items;
  }

  validateRules<T extends object>(items: T[] | undefined, name: string) {
    const rules = this.validateList(items, name);
    if (!rules.every(isRecord)) {
      throw new HttpError(400, `Exclusion rule batch "${name}" must contain objects`);
    }
    return rules;
  }

  validateId(id: unknown) {
    return this.fields.validateId(id, "Exclusion rule id");
  }
}
