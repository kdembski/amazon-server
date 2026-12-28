import { describe, expect, it, vi } from "vitest";
import { AmazonAdController } from "@/modules/marketplaces/amazon/controllers/AmazonAdController";
import { AmazonAdService } from "@/modules/marketplaces/amazon/services/AmazonAdService";
import { AmazonAdScrapeResultService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapeResultService";
import { AmazonAdScrapingService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapingService";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { SelectableController } from "@/shared/crud/controllers/SelectableController";
import { DeletableController } from "@/shared/crud/controllers/DeletableController";
import { fakeRequest, fakeResponse } from "@tests/support/fakes";

const setup = () => {
  const resultService = {
    applyBatch: vi.fn().mockResolvedValue({ prices: 1, deleted: 2 }),
  };
  const service = {
    getForScraping: vi.fn().mockResolvedValue([{ id: 1, asin: "A" }]),
    createMany: vi.fn().mockResolvedValue({ count: 1 }),
    selectable: {},
    creatable: {},
    deletable: {},
  };
  return {
    service,
    resultService,
    controller: new AmazonAdController(
      service as unknown as AmazonAdService,
      undefined,
      undefined,
      undefined,
      service as unknown as AmazonAdScrapingService,
      resultService as unknown as AmazonAdScrapeResultService
    ),
  };
};

describe("AmazonAdController", () => {
  it("composes selectable, creatable and deletable controllers", () => {
    const { controller } = setup();
    expect(controller.selectable).toBeInstanceOf(SelectableController);
    expect(controller.creatable).toBeInstanceOf(CreatableController);
    expect(controller.deletable).toBeInstanceOf(DeletableController);
  });

  it("getForScraping parses batchSize and defaults to 50", async () => {
    const { service, controller } = setup();
    const { response, json } = fakeResponse();

    await controller.getForScraping(fakeRequest({ query: { batchSize: "7" } }), response);
    await controller.getForScraping(fakeRequest({ query: {} }), response);

    expect(service.getForScraping.mock.calls.map(([c]) => c)).toEqual([7, 50]);
    expect(json).toHaveBeenCalledWith([{ id: 1, asin: "A" }]);
  });

  it("getForScraping answers 400 for an invalid batchSize", async () => {
    const { service, controller } = setup();
    const { response, status } = fakeResponse();

    await controller.getForScraping(fakeRequest({ query: { batchSize: "-5" } }), response);

    expect(status).toHaveBeenCalledWith(400);
    expect(service.getForScraping).not.toHaveBeenCalled();
  });

  it("create sends an array to createMany and one ad to the creatable controller", async () => {
    const { service, controller } = setup();
    const create = vi.spyOn(controller.creatable, "create").mockResolvedValue(undefined);
    const { response, json } = fakeResponse();
    const ad = { asin: "A", name: "n", image: "i", categoryName: "c" };

    await controller.create(fakeRequest({ body: [ad] }), response);
    const single = fakeRequest({ body: ad });
    await controller.create(single, response);

    expect(service.createMany).toHaveBeenCalledWith([ad]);
    expect(json).toHaveBeenCalledWith({ count: 1 });
    expect(create).toHaveBeenCalledWith(single, response);
  });

  it("applyBatch forwards the body and returns the result", async () => {
    const { resultService, controller } = setup();
    const { response, json } = fakeResponse();
    const body = { prices: [{ id: 2, prices: [] }], deleted: [3, 4] };

    await controller.applyBatch(fakeRequest({ body }), response);
    await controller.applyBatch(
      fakeRequest({ body, headers: { "idempotency-key": "batch-1" } }),
      response
    );

    expect(resultService.applyBatch.mock.calls).toEqual([
      [body, undefined],
      [body, "batch-1"],
    ]);
    expect(json).toHaveBeenCalledWith({ prices: 1, deleted: 2 });
  });

  it("sends error responses when the service throws", async () => {
    const { service, resultService, controller } = setup();
    service.getForScraping.mockRejectedValue(new Error("b"));
    resultService.applyBatch.mockRejectedValue(new Error("d"));
    service.createMany.mockRejectedValue(new Error("e"));
    const { response, status, send, json } = fakeResponse();

    await controller.getForScraping(fakeRequest({ query: {} }), response);
    await controller.applyBatch(fakeRequest({ body: { prices: [], deleted: [] } }), response);
    await controller.create(fakeRequest({ body: [] }), response);

    expect(status).toHaveBeenCalledTimes(3);
    expect(status).toHaveBeenCalledWith(500);
    expect(send.mock.calls.map(([m]) => m)).toEqual(["b", "d", "e"]);
    expect(json).not.toHaveBeenCalled();
  });
});
