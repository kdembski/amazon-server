import { describe, expect, it, vi } from "vitest";
import { OnDemandController } from "@/modules/on-demand/controllers/OnDemandController";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { fakeRequest, fakeResponse } from "@tests/support/fakes";

const setup = () => {
  const getForScraping = vi.fn().mockReturnValue([{ id: "r1", input: { queries: ["a"] } }]);
  const applyResults = vi.fn().mockReturnValue(1);
  const queue = { getForScraping, applyResults } as unknown as OnDemandQueue;
  return { controller: new OnDemandController("ceneo", "search", queue), getForScraping, applyResults };
};

describe("OnDemandController", () => {
  it("getForScraping hands out batchSize requests of its site and type", async () => {
    const { controller, getForScraping } = setup();
    const { response, json } = fakeResponse();

    await controller.getForScraping(fakeRequest({ query: { batchSize: "3" } }), response);

    expect(getForScraping).toHaveBeenCalledWith("ceneo", "search", 3);
    expect(json).toHaveBeenCalledWith([{ id: "r1", input: { queries: ["a"] } }]);
  });

  it("getForScraping takes 50 without a batchSize and answers 400 for an invalid one", async () => {
    const { controller, getForScraping } = setup();
    const { response, status } = fakeResponse();

    await controller.getForScraping(fakeRequest(), fakeResponse().response);
    await controller.getForScraping(fakeRequest({ query: { batchSize: "x" } }), response);

    expect(getForScraping.mock.calls).toEqual([["ceneo", "search", 50]]);
    expect(status).toHaveBeenCalledWith(400);
  });

  it("applyBatch applies the validated results and returns how many resolved a request", async () => {
    const { controller, applyResults } = setup();
    const { response, json } = fakeResponse();
    const results = [{ id: "r1", status: "failed", error: "blocked" }];

    await controller.applyBatch(fakeRequest({ body: { results } }), response);

    expect(applyResults).toHaveBeenCalledWith("ceneo", "search", results);
    expect(json).toHaveBeenCalledWith({ applied: 1 });
  });

  it("applyBatch answers 400 for a body without results", async () => {
    const { controller, applyResults } = setup();
    const { response, status } = fakeResponse();

    await controller.applyBatch(fakeRequest({ body: {} }), response);

    expect(status).toHaveBeenCalledWith(400);
    expect(applyResults).not.toHaveBeenCalled();
  });
});
