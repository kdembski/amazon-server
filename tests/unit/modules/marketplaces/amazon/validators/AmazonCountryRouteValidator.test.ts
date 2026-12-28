import { describe, expect, it } from "vitest";
import { AmazonCountryRouteValidator } from "@/modules/marketplaces/amazon/validators/AmazonCountryRouteValidator";

const validator = new AmazonCountryRouteValidator();
const route = { countryId: 3, priority: -1, proxyType: "mixed1/2", pdpSource: "twister", maxAttempts: 2 };
const error = (message: string) => expect.objectContaining({ status: 400, message });

const INVALID: [string, unknown, string][] = [
  ...[1.5, "3", null].map((value): [string, unknown, string] => {
    return ["priority", value, `Route priority ${JSON.stringify(value)} must be an integer`];
  }),
  ...["", 5, "x".repeat(16)].map((value): [string, unknown, string] => {
    return ["proxyType", value, "Route proxyType must be a string of 1-15 characters"];
  }),
  ...["twister,awd", "dp"].map((value): [string, unknown, string] => {
    return ["pdpSource", value, `Route pdpSource "${value}" must be one of aod, twister, awd`];
  }),
  ...[1, 21, 2.5, "6"].map((value): [string, unknown, string] => {
    return ["maxAttempts", value, `Route maxAttempts ${JSON.stringify(value)} must be an integer from 2 to 20`];
  }),
];

describe("AmazonCountryRouteValidator", () => {
  it("returns the known fields of a valid route", () => {
    expect(validator.validateCreate({ ...route, extra: 1 } as never)).toEqual(route);
    expect(validator.validateUpdate({ maxAttempts: 20 })).toEqual({ maxAttempts: 20 });
  });

  it.each([[0], [1.5], ["3"], [undefined], [2_147_483_648]])("rejects countryId %j", (countryId) => {
    expect(() => validator.validateCreate({ ...route, countryId } as never)).toThrow(
      error(`Route countryId ${JSON.stringify(countryId)} must be a positive integer`)
    );
  });

  it.each(INVALID)("rejects %s %j", (field, value, message) => {
    expect(() => validator.validateCreate({ ...route, [field]: value } as never)).toThrow(error(message));
    expect(() => validator.validateUpdate({ [field]: value })).toThrow(error(message));
  });
});
