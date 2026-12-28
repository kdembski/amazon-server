import { describe, expect, it } from "vitest";
import { AmazonAdBatchValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdBatchValidator";

const validator = new AmazonAdBatchValidator();
const price = { countryId: 1, value: 9.99, shippedByAmazon: true };

describe("AmazonAdBatchValidator", () => {
  it("returns a valid batch without unknown price fields", () => {
    const body = { prices: [{ id: 1, prices: [{ ...price, extra: 1 }], missingRouteIds: [2] }], deleted: [3] };

    expect(validator.validate(body)).toEqual({
      batch: { prices: [{ id: 1, prices: [price], missingRouteIds: [2] }], deleted: [3] },
      skipped: [],
    });
  });

  it("defaults missingRouteIds to an empty list", () => {
    expect(validator.validate({ prices: [{ id: 1, prices: [] }], deleted: [] }).batch.prices).toEqual([
      { id: 1, prices: [], missingRouteIds: [] },
    ]);
  });

  it("leaves out only the invalid parts", () => {
    const noValue = { countryId: 2, shippedByAmazon: false };
    const { batch, skipped } = validator.validate({
      prices: [{ id: 1, prices: [price, noValue], missingRouteIds: [2, "x"] }, { id: "2", prices: [] }, { id: 3 }],
      deleted: [4, "5"],
    });

    expect(batch).toEqual({ prices: [{ id: 1, prices: [price], missingRouteIds: [2] }], deleted: [4] });
    expect(skipped).toEqual([
      "5",
      { id: "2", prices: [] },
      { id: 3 },
      { id: 1, price: noValue },
      { id: 1, routeId: "x" },
    ]);
  });

  it.each([[undefined], [[]], [{}], [{ prices: [] }], [{ prices: {}, deleted: [] }]])("rejects the body %j", (body) => {
    expect(() => validator.validate(body)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
