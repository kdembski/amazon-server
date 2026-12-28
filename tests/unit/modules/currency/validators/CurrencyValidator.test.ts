import { describe, expect, it } from "vitest";
import { CurrencyValidator } from "@/modules/currency/validators/CurrencyValidator";

const validator = new CurrencyValidator();
const dto = { name: "Euro", code: "EUR", symbol: "€" };
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("CurrencyValidator", () => {
  it("returns the known fields of a create", () => {
    expect(validator.validateCreate({ ...dto, id: 5 } as typeof dto)).toEqual(dto);
  });

  it.each([[{ name: "" }], [{ code: undefined }], [{ symbol: 1 }]])("rejects a create with %j", (fields) => {
    rejects(() => validator.validateCreate({ ...dto, ...fields } as any));
  });

  it("returns only the sent fields of an update", () => {
    expect(validator.validateUpdate({ symbol: "€" })).toEqual({ symbol: "€" });
  });

  it.each([[{ name: null }], [{ code: "x".repeat(64) }], [{ symbol: "" }]])("rejects an update with %j", (fields) => {
    rejects(() => validator.validateUpdate(fields as any));
  });
});
