import { describe, expect, it, vi } from "vitest";
import { AmazonAdDetailsService } from "@/modules/marketplaces/amazon/services/AmazonAdDetailsService";
import { AmazonDealCheckSourceService } from "@/modules/marketplaces/amazon/services/AmazonDealCheckSourceService";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { buildAd } from "@tests/support/factories";
import { fakeSystemLogService } from "@tests/support/fakes";

const ad = buildAd({ asin: "B000TEST01" });
const empty = { brand: null, model: null, quantity: null, used: false, gtin: null, other: "" };

const setup = (getOutput: (site: string) => unknown) => {
  const request = vi.fn(async (site: string, _type: string, _input: unknown) => getOutput(site));
  const store = vi.fn().mockResolvedValue(undefined);
  const logger = fakeSystemLogService();
  const service = new AmazonDealCheckSourceService(
    { request } as unknown as OnDemandQueue,
    undefined,
    { store } as unknown as AmazonAdDetailsService,
    logger.service
  );
  return { service, request, store, logger };
};

describe("AmazonDealCheckSourceService", () => {
  it.each([
    ["the output with an attribute", { ...empty, brand: "Bosch" }, { ...empty, brand: "Bosch" }],
    ["the output of a used product", { ...empty, used: true }, { ...empty, used: true }],
    ["null for a missing page", empty, null],
    ["null for a failed request", null, null],
  ])("getDetails gives %s and saves only details", async (_name, output, expected) => {
    const { service, request, store } = setup(() => output);

    expect(await service.getDetails(ad)).toEqual(expected);
    expect(request).toHaveBeenCalledWith("amazon", "details", { asin: "B000TEST01", tld: "pl" });
    expect(store.mock.calls).toEqual(expected ? [[ad.id, expected]] : []);
  });

  it("getDetails returns the details when saving them fails", async () => {
    const output = { ...empty, brand: "Bosch" };
    const error = new Error("db down");
    const { service, store, logger } = setup(() => output);
    store.mockRejectedValue(error);

    expect(await service.getDetails(ad)).toEqual(output);
    expect(logger.error).toHaveBeenCalledWith(
      "AmazonDealCheckSourceService",
      "Saving the details of B000TEST01 failed",
      { asin: "B000TEST01", error }
    );
  });

  it("getOffers searches every site with every query and labels each offer once with its site", async () => {
    const offer = { name: "Bosch", price: 10 };
    const { service, request } = setup((site) => (site === "skapiec" ? null : { offers: [offer] }));

    expect(await service.getOffers(["a", "b"])).toEqual([
      { ...offer, site: "Ceneo" },
      { ...offer, site: "Allegro" },
    ]);
    expect(request.mock.calls.map(([site, , input]) => [site, input])).toEqual([
      ["ceneo", { query: "a" }],
      ["skapiec", { query: "a" }],
      ["allegro", { query: "a" }],
      ["ceneo", { query: "b" }],
      ["skapiec", { query: "b" }],
      ["allegro", { query: "b" }],
    ]);
  });
});
