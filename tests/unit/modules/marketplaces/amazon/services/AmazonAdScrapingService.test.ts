import { describe, expect, it, vi } from "vitest";
import { AmazonAdScrapingService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapingService";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdMissingService } from "@/modules/marketplaces/amazon/services/AmazonAdMissingService";
import { Mutex } from "@/modules/marketplaces/amazon/utils/Mutex";
import { LogThrottle } from "@/shared/logging/services/LogThrottle";
import { deferred, unitLogger } from "../../../../../support/fakes";

type ScrapAd = { id: number; asin: string; name: string };

const setup = () => {
  const repository = {
    getForScraping: vi.fn().mockResolvedValue([]),
    updateScrapedAt: vi.fn().mockResolvedValue(0),
  };
  const missingService = { getRouteIdsByAd: vi.fn().mockResolvedValue({}) };
  const service = new AmazonAdScrapingService(
    repository as unknown as AmazonAdRepository,
    missingService as unknown as AmazonAdMissingService,
    new Mutex(),
    new LogThrottle(60_000)
  );
  return { service, repository, missingService };
};

describe("AmazonAdScrapingService", () => {
  it("fetches matching ads, bumps scrapedAt and adds the routes to skip", async () => {
    const { service, repository, missingService } = setup();
    const ads: ScrapAd[] = [
      { id: 10, asin: "A", name: "Drill" },
      { id: 11, asin: "B", name: "Saw" },
    ];
    repository.getForScraping.mockResolvedValue(ads);
    missingService.getRouteIdsByAd.mockResolvedValue({ 10: [3, 4] });

    const result = await service.getForScraping(2);

    expect(repository.getForScraping).toHaveBeenCalledWith(2);
    expect(repository.updateScrapedAt).toHaveBeenCalledWith([10, 11]);
    expect(missingService.getRouteIdsByAd).toHaveBeenCalledWith([10, 11]);
    expect(result).toEqual([
      { id: 10, asin: "A", name: "Drill", skipRouteIds: [3, 4] },
      { id: 11, asin: "B", name: "Saw", skipRouteIds: [] },
    ]);
  });

  it("starts a concurrent call only after the one in flight stamped its ads", async () => {
    const { service, repository } = setup();
    const first = deferred<ScrapAd[]>();
    repository.getForScraping.mockReturnValueOnce(first.promise).mockResolvedValue([]);

    const call1 = service.getForScraping(1);
    const call2 = service.getForScraping(1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(repository.getForScraping).toHaveBeenCalledTimes(1);

    first.resolve([]);
    await call1;
    await call2;
    expect(repository.getForScraping).toHaveBeenCalledTimes(2);
  });

  it("serves the next call after one that threw", async () => {
    const { service, repository } = setup();
    repository.getForScraping.mockRejectedValueOnce(new Error("db down")).mockResolvedValue([]);

    await expect(service.getForScraping(1)).rejects.toThrow("db down");
    expect(await service.getForScraping(1)).toEqual([]);
  });
});

describe("AmazonAdScrapingService empty batches", () => {
  it("warns once per interval when no ads are left to scrape", async () => {
    const { service } = setup();

    await service.getForScraping(50);
    await service.getForScraping(50);

    expect(unitLogger().warn).toHaveBeenCalledTimes(1);
    expect(unitLogger().warn).toHaveBeenCalledWith(
      "AmazonAdScrapingService",
      "No ads to scrape, the scrapers got an empty batch",
      { batchSize: 50 }
    );
  });

  it("does not warn about a batch of size 0", async () => {
    const { service } = setup();

    await service.getForScraping(0);

    expect(unitLogger().warn).not.toHaveBeenCalled();
  });
});
