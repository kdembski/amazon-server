import { describe, expect, it } from "vitest";
import { AmazonCountryValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryValidator";

const validator = new AmazonCountryValidator();
const dto = { countryId: 1, tld: "pl", scraped: true, active: false };
const rejects = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ status: 400 }));

describe("AmazonCountryValidator", () => {
  it("returns the known fields of a create", () => {
    expect(validator.validateCreate({ ...dto, id: 5 } as typeof dto)).toEqual(dto);
  });

  it.each([[{ countryId: 0 }], [{ tld: "x".repeat(16) }], [{ scraped: undefined }], [{ active: "true" }]])("rejects a create with %j", (fields) => {
    rejects(() => validator.validateCreate({ ...dto, ...fields } as any));
  });

  it("returns only the sent fields of an update", () => {
    expect(validator.validateUpdate({ active: true })).toEqual({ active: true });
  });

  it.each([[{ tld: "" }], [{ scraped: null }], [{ active: 1 }]])("rejects an update with %j", (fields) => {
    rejects(() => validator.validateUpdate(fields as any));
  });
});
