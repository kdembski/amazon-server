import { describe, expect, it, vi } from "vitest";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { BusinessLogRepository } from "@/modules/monitoring/repositories/BusinessLogRepository";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import { ActivityCount } from "@/modules/monitoring/types/activity-count.types";
import { deferred } from "../../../../support/fakes";

const setup = () => {
  const repository = {
    createMany: vi.fn().mockResolvedValue(1),
    getSum: vi.fn().mockResolvedValue(0),
    getData: vi.fn().mockResolvedValue([]),
  };
  const counter = { counts: new Map<string, ActivityCount>() };
  const service = new ActivityCountService(
    repository as unknown as BusinessLogRepository,
    counter as unknown as ActivityCounter
  );
  return { service, repository, counter };
};

const event = (type: string, count: number) => ({
  type,
  marketplace: "amazon",
  data: { count, prices: {}, countries: {} },
  createdAt: expect.any(Date),
});

const count = (type: string, value: number) => {
  return { type, marketplace: "amazon", count: value, prices: {}, countries: {} };
};

describe("ActivityCountService", () => {
  it("increments the count of a type and marketplace", () => {
    const { service, counter } = setup();

    service.increment("ad_scraped", "amazon");
    service.increment("ad_scraped", "amazon");
    service.increment("price_drop_sent", "amazon");

    expect([...counter.counts.values()]).toEqual([
      count("ad_scraped", 2),
      count("price_drop_sent", 1),
    ]);
  });

  it("incrementBy adds a count without countries and skips 0", () => {
    const { service, counter } = setup();

    service.incrementBy("ad_created", "amazon", 3);
    service.incrementBy("ad_created", "amazon", 2);
    service.incrementBy("ad_deleted", "amazon", 0);

    expect([...counter.counts.values()]).toEqual([count("ad_created", 5)]);
  });

  it("counts items by their number of distinct countries and by country", () => {
    const { service, counter } = setup();

    service.increment("ad_scraped", "amazon", [1, 2, 3, 3]);
    service.increment("ad_scraped", "amazon", [1, 2, 3]);
    service.increment("ad_scraped", "amazon", [4]);
    service.increment("ad_scraped", "amazon");

    expect(counter.counts.get("ad_scraped:amazon")).toEqual({
      type: "ad_scraped",
      marketplace: "amazon",
      count: 4,
      prices: { 1: 1, 3: 2 },
      countries: { 1: 2, 2: 2, 3: 2, 4: 1 },
    });
  });

  it("flush stores one event per count and starts from zero", async () => {
    const { service, repository, counter } = setup();
    service.increment("ad_scraped", "amazon");
    service.increment("ad_scraped", "amazon");

    await service.flush();

    expect(repository.createMany).toHaveBeenCalledWith([event("ad_scraped", 2)]);
    expect(counter.counts.size).toBe(0);
  });

  it("flush writes nothing without counts", async () => {
    const { service, repository } = setup();

    await service.flush();

    expect(repository.createMany).not.toHaveBeenCalled();
  });

  it("keeps the increments made during the write for the next flush", async () => {
    const { service, repository, counter } = setup();
    const write = deferred<number>();
    repository.createMany.mockReturnValue(write.promise);
    service.increment("ad_scraped", "amazon");

    const flushing = service.flush();
    service.increment("ad_scraped", "amazon");
    write.resolve(1);
    await flushing;

    expect(repository.createMany).toHaveBeenCalledWith([event("ad_scraped", 1)]);
    expect(counter.counts.get("ad_scraped:amazon")?.count).toBe(1);
  });

  it("puts the counts of a failed write back and rethrows", async () => {
    const { service, repository, counter } = setup();
    const error = new Error("db down");
    const write = deferred<number>();
    repository.createMany.mockReturnValue(write.promise);
    service.increment("ad_scraped", "amazon", [1, 2]);
    service.increment("ad_scraped", "amazon");
    service.increment("price_drop_sent", "amazon");

    const flushing = service.flush();
    service.increment("ad_scraped", "amazon", [2]);
    write.reject(error);

    await expect(flushing).rejects.toBe(error);
    expect([...counter.counts.values()]).toEqual([
      {
        type: "ad_scraped",
        marketplace: "amazon",
        count: 3,
        prices: { 1: 1, 2: 1 },
        countries: { 1: 1, 2: 2 },
      },
      count("price_drop_sent", 1),
    ]);
    expect(service.getPendingCount()).toBe(4);
  });

  it("getScrapedCounts sums the scraped ads and those with at least the given number of prices", async () => {
    const { service, repository } = setup();
    const from = new Date(1);
    const to = new Date(2);
    repository.getSum.mockResolvedValue(9);
    repository.getData.mockResolvedValue([{ data: { prices: { 3: 2, 4: 3 } }, createdAt: from }]);

    expect(await service.getScrapedCounts(4, { from, to })).toStrictEqual({ scraped: 9, comparable: 3, minPrices: 4 });
    expect(repository.getSum).toHaveBeenCalledWith("ad_scraped", from, to);
    expect(repository.getData).toHaveBeenCalledWith("ad_scraped", from, to);
  });

  it.each([
    [undefined, undefined, 0],
    [0, 0, 1],
  ])("getScrapedCounts with minPrices %s gives comparable %s", async (minPrices, comparable, reads) => {
    const { service, repository } = setup();

    const counts = await service.getScrapedCounts(minPrices, { from: new Date(1), to: new Date(2) });

    expect(repository.getData).toHaveBeenCalledTimes(reads);
    expect(counts).toStrictEqual({ scraped: 0, comparable, minPrices });
  });

  it("getCountWithMinPrices sums the items with at least the given number of prices", async () => {
    const { service, repository } = setup();
    const from = new Date(1);
    const to = new Date(2);
    repository.getData.mockResolvedValue([
      { data: { count: 9, prices: { 3: 2, 4: 3, 10: 4 } }, createdAt: new Date(0) },
      { data: { count: 1 }, createdAt: new Date(0) },
      { data: { count: 2, prices: { 5: 2 } }, createdAt: new Date(0) },
    ]);

    expect(await service.getCountWithMinPrices("ad_scraped", 4, from, to)).toBe(9);
    expect(repository.getData).toHaveBeenCalledWith("ad_scraped", from, to);
  });

  it("getHourlyCountWithMinPrices sums the items with at least the given number of prices per UTC hour", async () => {
    const { service, repository } = setup();
    const from = new Date(1);
    const to = new Date(2);
    const at = (iso: string) => new Date(iso);
    repository.getData.mockResolvedValue([
      { data: { count: 5, prices: { 4: 5 } }, createdAt: at("2026-10-26T11:10:00Z") },
      { data: { count: 3, prices: { 2: 1, 4: 2 } }, createdAt: at("2026-10-26T10:59:00Z") },
      { data: { count: 1, prices: { 6: 1 } }, createdAt: at("2026-10-26T10:00:00Z") },
    ]);

    expect(await service.getHourlyCountWithMinPrices("ad_scraped", 4, from, to)).toEqual([
      { t: "2026-10-26T10:00:00.000Z", value: 3 },
      { t: "2026-10-26T11:00:00.000Z", value: 5 },
    ]);
    expect(repository.getData).toHaveBeenCalledWith("ad_scraped", from, to);
  });
});
