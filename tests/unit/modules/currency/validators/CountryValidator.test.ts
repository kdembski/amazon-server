import { describe, expect, it } from "vitest";
import { CountryValidator } from "@/modules/currency/validators/CountryValidator";

const validator = new CountryValidator();
const dto = { name: "Poland", code: "pl", currencyId: 1 };
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("CountryValidator", () => {
  it("returns the known fields of a create", () => {
    expect(validator.validateCreate({ ...dto, id: 5 } as typeof dto)).toEqual(dto);
  });

  it.each([[{ name: "" }], [{ code: undefined }], [{ currencyId: "1" }]])("rejects a create with %j", (fields) => {
    rejects(() => validator.validateCreate({ ...dto, ...fields } as any));
  });

  it("returns only the sent fields of an update", () => {
    expect(validator.validateUpdate({ code: "pl" })).toEqual({ code: "pl" });
  });

  it.each([[{ name: null }], [{ code: "x".repeat(64) }], [{ currencyId: 0 }]])("rejects an update with %j", (fields) => {
    rejects(() => validator.validateUpdate(fields as any));
  });
});
