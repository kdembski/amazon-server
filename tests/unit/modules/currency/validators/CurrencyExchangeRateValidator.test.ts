import { describe, expect, it } from "vitest";
import { CurrencyExchangeRateValidator } from "@/modules/currency/validators/CurrencyExchangeRateValidator";

const validator = new CurrencyExchangeRateValidator();
const dto = { value: 4.3, sourceId: 1, targetId: 2 };
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("CurrencyExchangeRateValidator", () => {
  it("returns the known fields of a create", () => {
    expect(validator.validateCreate({ ...dto, id: 5 } as typeof dto)).toEqual(dto);
  });

  it.each([[{ value: 0 }], [{ value: "4.3" }], [{ value: NaN }], [{ value: 1_000_000 }], [{ sourceId: "1" }], [{ targetId: undefined }]])("rejects a create with %j", (fields) => {
    rejects(() => validator.validateCreate({ ...dto, ...fields } as any));
  });

  it("returns only the sent fields of an update", () => {
    expect(validator.validateUpdate({ value: 4.5 })).toEqual({ value: 4.5 });
  });

  it.each([[{}], [{ value: -1 }]])("rejects an update with %j", (fields) => {
    rejects(() => validator.validateUpdate(fields as any));
  });
});
