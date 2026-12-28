import { describe, expect, it, vi } from "vitest";
import { AmazonDealCheckSourceService } from "@/modules/marketplaces/amazon/services/AmazonDealCheckSourceService";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { buildAd } from "@tests/support/factories";

const ad = buildAd({ asin: "B000TEST01" });
const empty = { brand: null, model: null, quantity: null, used: false, gtin: null, other: "" };

const setup = (getOutput: (site: string) => unknown) => {
  const request = vi.fn(async (site: string, _type: string, _input: unknown) => getOutput(site));
  return { service: new AmazonDealCheckSourceService({ request } as unknown as OnDemandQueue), request };
};

describe("AmazonDealCheckSourceService", () => {
  it.each([
    ["the output with an attribute", { ...empty, brand: "Bosch" }, { ...empty, brand: "Bosch" }],
    ["the output of a used product", { ...empty, used: true }, { ...empty, used: true }],
    ["null for a missing page", empty, null],
    ["null for a failed request", null, null],
  ])("getDetails gives %s", async (_name, output, expected) => {
    const { service, request } = setup(() => output);

    expect(await service.getDetails(ad)).toEqual(expected);
    expect(request).toHaveBeenCalledWith("amazon", "details", { asin: "B000TEST01", tld: "pl" });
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
