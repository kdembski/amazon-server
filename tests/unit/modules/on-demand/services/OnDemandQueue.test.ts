import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ON_DEMAND_TIMEOUT_MS, OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { fakeSystemLogService } from "../../../../support/fakes";

const setup = () => {
  const logger = fakeSystemLogService();
  return { queue: new OnDemandQueue(logger.service), logger };
};

const search = { queries: ["Transcend SDC500S"] };

describe("OnDemandQueue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is one instance", () => {
    expect(OnDemandQueue.getInstance()).toBe(OnDemandQueue.getInstance());
  });

  it("hands out the oldest requests of the site and type, at most batchSize, and removes them", () => {
    const { queue } = setup();
    void queue.request("ceneo", "search", { queries: ["a"] });
    void queue.request("ceneo", "search", { queries: ["b"] });
    void queue.request("ceneo", "search", { queries: ["c"] });
    void queue.request("amazon", "details", { asin: "B0X", tld: "pl" });

    const first = queue.getForScraping("ceneo", "search", 2);

    expect(first.map(({ input }) => input)).toEqual([{ queries: ["a"] }, { queries: ["b"] }]);
    expect(first[0].id).toEqual(expect.any(String));
    expect(first[0].id).not.toBe(first[1].id);
    expect(queue.getForScraping("ceneo", "search", 2).map(({ input }) => input)).toEqual([{ queries: ["c"] }]);
    expect(queue.getForScraping("ceneo", "search", 2)).toEqual([]);
    expect(queue.getForScraping("amazon", "details", 5)).toHaveLength(1);
  });

  it("hands out each request with the time left until its timeout", async () => {
    const { queue } = setup();
    void queue.request("ceneo", "search", search);
    await vi.advanceTimersByTimeAsync(4000);

    expect(queue.getForScraping("ceneo", "search", 1)[0].timeoutMs).toBe(ON_DEMAND_TIMEOUT_MS - 4000);
  });

  it("hands out nothing for a site and type without requests", () => {
    expect(setup().queue.getForScraping("skapiec", "search", 5)).toEqual([]);
  });

  it("resolves a request with the output of an ok result", async () => {
    const { queue } = setup();
    const pending = queue.request("ceneo", "search", search);
    const [{ id }] = queue.getForScraping("ceneo", "search", 1);

    expect(queue.applyResults("ceneo", "search", [{ id, status: "ok", output: { offers: [] } }])).toBe(1);
    await expect(pending).resolves.toEqual({ offers: [] });
  });

  it("resolves null for a failed result and logs a warning", async () => {
    const { queue, logger } = setup();
    const pending = queue.request("ceneo", "search", search);
    const [{ id }] = queue.getForScraping("ceneo", "search", 1);

    queue.applyResults("ceneo", "search", [{ id, status: "failed", error: "turnstile" }]);

    await expect(pending).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalledWith("OnDemandQueue", "On-demand ceneo/search failed", {
      id,
      error: "turnstile",
      input: search,
    });
  });

  it("resolves null after 30 s and logs a warning", async () => {
    const { queue, logger } = setup();
    const pending = queue.request("skapiec", "search", search);

    await vi.advanceTimersByTimeAsync(ON_DEMAND_TIMEOUT_MS - 1);
    expect(logger.warn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(ON_DEMAND_TIMEOUT_MS).toBe(30_000);
    await expect(pending).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalledWith("OnDemandQueue", "On-demand skapiec/search timed out", {
      id: expect.any(String),
      input: search,
    });
  });

  it("drops a request that timed out while still queued", async () => {
    const { queue } = setup();
    void queue.request("ceneo", "search", search);

    await vi.advanceTimersByTimeAsync(ON_DEMAND_TIMEOUT_MS);

    expect(queue.getForScraping("ceneo", "search", 5)).toEqual([]);
  });

  it("ignores a result that comes after the timeout", async () => {
    const { queue } = setup();
    const pending = queue.request("ceneo", "search", search);
    const [{ id }] = queue.getForScraping("ceneo", "search", 1);
    await vi.advanceTimersByTimeAsync(ON_DEMAND_TIMEOUT_MS);

    expect(queue.applyResults("ceneo", "search", [{ id, status: "ok", output: { offers: [] } }])).toBe(0);
    await expect(pending).resolves.toBeNull();
  });

  it("ignores the second result for the same id", async () => {
    const { queue } = setup();
    const pending = queue.request("amazon", "details", { asin: "B0X", tld: "pl" });
    const [{ id }] = queue.getForScraping("amazon", "details", 1);

    expect(queue.applyResults("amazon", "details", [{ id, status: "ok", output: { details: "first" } }])).toBe(1);
    expect(queue.applyResults("amazon", "details", [{ id, status: "ok", output: { details: "second" } }])).toBe(0);
    await expect(pending).resolves.toEqual({ details: "first" });
  });
});
