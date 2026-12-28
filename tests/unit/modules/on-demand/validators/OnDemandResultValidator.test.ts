import { describe, expect, it } from "vitest";
import { OnDemandResultValidator } from "@/modules/on-demand/validators/OnDemandResultValidator";

const validator = new OnDemandResultValidator();
const offer = { name: "Transcend SDXC 128GB", price: 313.22 };

const detailsOutput = {
  brand: "Logitech",
  model: "MX Master 3S",
  quantity: 1,
  used: false,
  color: null,
  size: null,
  weight: null,
  capacity: null,
  gtin: null,
  other: "",
};

describe("OnDemandResultValidator", () => {
  it.each([null, {}, { results: {} }, []])("rejects %j without a results array", (body) => {
    expect(() => validator.validateBatch("search", body)).toThrow(
      expect.objectContaining({ status: 400, message: "results must be an array" })
    );
  });

  it.each([
    [null],
    [{ status: "ok", output: { offers: [] } }],
    [{ id: 1, status: "ok", output: { offers: [] } }],
    [{ id: "r1", status: "done" }],
    [{ id: "r1", status: "failed" }],
  ])("rejects the item %j", (item) => {
    expect(() => validator.validateBatch("search", { results: [item] })).toThrow(
      expect.objectContaining({ status: 400, message: "results must contain { id, status: ok | failed }" })
    );
  });

  it("keeps a failed item with its error", () => {
    const results = [{ id: "r1", status: "failed", error: "turnstile" }];

    expect(validator.validateBatch("search", { results })).toEqual(results);
  });

  it("keeps details and search outputs of the right shape", () => {
    const details = [
      { id: "r1", status: "ok", output: detailsOutput },
      { id: "r4", status: "ok", output: { ...detailsOutput, brand: null, quantity: null, used: true } },
    ];
    const search = [
      { id: "r2", status: "ok", output: { offers: [offer, { name: "b", price: 1, image: "https://a.allegroimg.com/s360/1" }] } },
      {
        id: "r5",
        status: "ok",
        output: { offers: [{ ...offer, rating: { average: 4.9, count: 11 }, recentlyBought: 20, offerCount: 7 }] },
      },
      {
        id: "r6",
        status: "ok",
        output: {
          offers: [{ ...offer, additionalImages: ["https://img/2"], parameters: [{ name: "Kolor", values: ["czarny"] }] }],
        },
      },
      { id: "r3", status: "ok", output: { offers: [] } },
    ];

    expect(validator.validateBatch("details", { results: details })).toEqual(details);
    expect(validator.validateBatch("search", { results: search })).toEqual(search);
  });

  it.each([
    ["search", { offers: "x" }],
    ["search", { offers: [{ name: "a", price: "1" }] }],
    ["search", { offers: [{ name: 1, price: 1 }] }],
    ["search", { offers: [{ name: "a", price: 1, image: 1 }] }],
    ["search", { offers: [null] }],
    ["search", { offers: [{ ...offer, rating: 4.9 }] }],
    ["search", { offers: [{ ...offer, rating: { average: "4.9", count: 11 } }] }],
    ["search", { offers: [{ ...offer, rating: { average: 4.9 } }] }],
    ["search", { offers: [{ ...offer, recentlyBought: "20" }] }],
    ["search", { offers: [{ ...offer, offerCount: "7" }] }],
    ["search", { offers: [{ ...offer, additionalImages: "https://img/2" }] }],
    ["search", { offers: [{ ...offer, additionalImages: [1] }] }],
    ["search", { offers: [{ ...offer, parameters: {} }] }],
    ["search", { offers: [{ ...offer, parameters: [null] }] }],
    ["search", { offers: [{ ...offer, parameters: [{ name: 1, values: [] }] }] }],
    ["search", { offers: [{ ...offer, parameters: [{ name: "Kolor", values: "czarny" }] }] }],
    ["search", null],
    ["details", { details: "Tytuł: x" }],
    ["details", { offers: [] }],
    ["details", null],
    ["details", { ...detailsOutput, brand: 1 }],
    ["details", { ...detailsOutput, quantity: "1" }],
    ["details", { ...detailsOutput, used: null }],
    ["details", { ...detailsOutput, other: null }],
  ] as const)("turns a %s item with the output %j into failed parse_error", (type, output) => {
    expect(validator.validateBatch(type, { results: [{ id: "r1", status: "ok", output }] })).toEqual([
      { id: "r1", status: "failed", error: "parse_error" },
    ]);
  });
});
