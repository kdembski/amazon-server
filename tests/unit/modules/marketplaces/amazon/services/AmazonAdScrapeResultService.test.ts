import { describe, expect, it, vi, Mock } from "vitest";
import _ from "lodash";
import { AmazonAdScrapeResultService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapeResultService";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdPriceService } from "@/modules/marketplaces/amazon/services/AmazonAdPriceService";
import { AnomalyManager } from "@/modules/anomalies/shared/AnomalyManager";
import { CountryOutlierManager } from "@/modules/anomalies/country-outlier/CountryOutlierManager";
import { PriceDropManager } from "@/modules/anomalies/price-drop/PriceDropManager";
import { AmazonAdListingPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdListingPriceMapper";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { IdempotencyCache } from "@/shared/http/IdempotencyCache";
import { AmazonAdMissingService } from "@/modules/marketplaces/amazon/services/AmazonAdMissingService";
import {
  buildAd,
  buildListingPrice,
  buildPrice,
} from "@tests/support/factories";
import {
  deferred,
  fakeActivityCountService,
  resetSingleton,
  unitLogger,
} from "@tests/support/fakes";

vi.mock("@/modules/anomalies/shared/AnomalyManager");
vi.mock("discord.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("discord.js")>();
  return { ...original, WebhookClient: vi.fn(function () { return {}; }) };
});

const setup = () => {
  const repository = {
    getByIds: vi.fn(),
  };
  const priceService = {
    store: vi.fn().mockResolvedValue(undefined),
    getComparisonByAd: vi.fn().mockResolvedValue([]),
  };
  const counter = fakeActivityCountService();
  const anomalyManager = { check: vi.fn() };
  const listingPrices = [[buildListingPrice()]];
  const priceMapper = { toListingPrices: vi.fn().mockReturnValue(listingPrices) };
  const missingService = { store: vi.fn().mockResolvedValue(0) };

  const service = new AmazonAdScrapeResultService(
    repository as unknown as AmazonAdRepository,
    priceService as unknown as AmazonAdPriceService,
    missingService as unknown as AmazonAdMissingService,
    counter.service,
    anomalyManager as unknown as AnomalyManager<AmazonAdSelectDto>,
    undefined,
    priceMapper as unknown as AmazonAdListingPriceMapper
  );

  return {
    service,
    repository,
    priceService,
    counter,
    anomalyManager,
    priceMapper,
    listingPrices,
    missingService,
  };
};

describe("AmazonAdScrapeResultService.applyBatch with an idempotency key", () => {
  const price = { value: 1, adId: 1, countryId: 1, shippedByAmazon: true };
  const batch = { prices: [{ id: 1, prices: [price] }], deleted: [5] };

  const setupBatch = () => {
    resetSingleton(IdempotencyCache);
    const context = setup();
    Object.assign(context.repository, {
      getByIds: vi.fn().mockResolvedValue([buildAd({ id: 1 })]),
      deleteMany: vi.fn().mockResolvedValue(1),
    });
    return context as typeof context & {
      repository: { getByIds: Mock; deleteMany: Mock };
    };
  };

  it("stores the prices of a key once and deletes again", async () => {
    const { service, repository, priceService, counter } = setupBatch();

    await service.applyBatch(batch, "key");
    await service.applyBatch(batch, "key");

    expect(priceService.store).toHaveBeenCalledTimes(1);
    expect(counter.increment).toHaveBeenCalledTimes(1);
    expect(repository.deleteMany).toHaveBeenCalledTimes(2);
    expect(counter.incrementBy).toHaveBeenCalledWith("ad_deleted", "amazon", 1);
  });

  it("waitForAnomalyChecks resolves after the checks of the batch", async () => {
    const { service, anomalyManager } = setupBatch();
    const check = deferred<void>();
    anomalyManager.check.mockReturnValue(check.promise);
    await service.applyBatch(batch);
    const done = vi.fn();

    const waiting = service.waitForAnomalyChecks().then(done);
    await new Promise((resolve) => setImmediate(resolve));
    expect(done).not.toHaveBeenCalled();

    check.resolve();
    await waiting;
    expect(anomalyManager.check).toHaveBeenCalledTimes(1);
  });

  it("stores the prices again for another key or without one", async () => {
    const { service, priceService } = setupBatch();

    await service.applyBatch(batch, "a");
    await service.applyBatch(batch, "b");
    await service.applyBatch(batch);
    await service.applyBatch(batch);

    expect(priceService.store).toHaveBeenCalledTimes(4);
  });

  it("does not store the prices again when the retry follows a failed delete", async () => {
    const { service, repository, priceService } = setupBatch();
    repository.deleteMany.mockRejectedValueOnce(new Error("lock"));

    await expect(service.applyBatch(batch, "key")).rejects.toThrow("lock");
    await service.applyBatch(batch, "key");

    expect(priceService.store).toHaveBeenCalledTimes(1);
    expect(repository.deleteMany).toHaveBeenCalledTimes(2);
  });

  it("stores the prices on retry when storing them failed", async () => {
    const { service, repository, priceService } = setupBatch();
    repository.getByIds.mockRejectedValueOnce(new Error("down"));

    await expect(service.applyBatch(batch, "key")).rejects.toThrow("down");
    await service.applyBatch(batch, "key");

    expect(priceService.store).toHaveBeenCalledTimes(1);
  });
});

describe("AmazonAdScrapeResultService.applyBatch anomaly checks", () => {
  it("counts every ad at once and checks anomalies 40 ads at a time", async () => {
    const { service, repository, priceService, counter, anomalyManager } = setup();
    const ids = _.range(1, 101);
    Object.assign(repository, {
      getByIds: vi.fn().mockResolvedValue(ids.map((id) => buildAd({ id }))),
    });
    const recent = ids.map(() => deferred<never[]>());
    ids.forEach((_id, i) => priceService.getComparisonByAd.mockReturnValueOnce(recent[i].promise));
    const price = (adId: number) => ({ value: 1, adId, countryId: 1, shippedByAmazon: true });

    await service.applyBatch({
      prices: ids.map((id) => ({ id, prices: [price(id)] })),
      deleted: [],
    });

    expect(counter.increment).toHaveBeenCalledTimes(100);
    expect(priceService.getComparisonByAd).toHaveBeenCalledTimes(40);

    recent.slice(0, 40).forEach((item) => item.resolve([]));
    await vi.waitFor(() => expect(priceService.getComparisonByAd).toHaveBeenCalledTimes(80));

    recent.slice(40).forEach((item) => item.resolve([]));
    await vi.waitFor(() => expect(anomalyManager.check).toHaveBeenCalledTimes(100));
  });

  it("goes on with the next ads when one check fails", async () => {
    const { service, repository, priceService, anomalyManager } = setup();
    const ids = _.range(1, 12);
    Object.assign(repository, {
      getByIds: vi.fn().mockResolvedValue(ids.map((id) => buildAd({ id }))),
    });
    priceService.getComparisonByAd.mockRejectedValueOnce(new Error("pool")).mockResolvedValue([]);

    await service.applyBatch({
      prices: ids.map((id) => ({ id, prices: [] })),
      deleted: [],
    });

    await vi.waitFor(() => expect(anomalyManager.check).toHaveBeenCalledTimes(10));
  });
});

describe("AmazonAdScrapeResultService.applyBatch", () => {
  const price = (adId: number, countryId = 1) => ({
    value: 1,
    adId,
    countryId,
    shippedByAmazon: true,
  });

  const setupBatch = (adIds: number[]) => {
    resetSingleton(IdempotencyCache);
    const context = setup();
    Object.assign(context.repository, {
      getByIds: vi.fn().mockResolvedValue(adIds.map((id) => buildAd({ id }))),
      deleteMany: vi.fn().mockResolvedValue(0),
    });
    return context;
  };

  it.each([
    ["code", { code: "P2024" }],
    ["errorCode", { errorCode: "P1001" }],
  ])(
    "rejects when the prices cannot be stored (%s)",
    async (_field, fields) => {
      const { service, priceService, counter } = setupBatch([1]);
      const error = Object.assign(new Error("pool"), fields);
      priceService.store.mockRejectedValueOnce(error);
      const batch = { prices: [{ id: 1, prices: [price(1)] }], deleted: [] };

      await expect(service.applyBatch(batch, "key")).rejects.toBe(error);
      expect(counter.increment).not.toHaveBeenCalled();

      await service.applyBatch(batch, "key");
      expect(priceService.store).toHaveBeenCalledTimes(2);
    }
  );

  it("skips the prices of ads missing in the database", async () => {
    const { service, priceService, counter, anomalyManager } = setupBatch([1]);

    await service.applyBatch({
      prices: [
        { id: 1, prices: [price(1)] },
        { id: 2, prices: [price(2)] },
        { id: 3, prices: [price(3)] },
      ],
      deleted: [],
    });

    expect(priceService.store).toHaveBeenCalledWith([price(1)]);
    expect(counter.increment).toHaveBeenCalledTimes(1);
    expect(unitLogger().warn).toHaveBeenCalledWith(
      "AmazonAdService",
      "Skipped the prices of 2 ads missing in the database",
      { adIds: [2, 3] }
    );
    await vi.waitFor(() => expect(anomalyManager.check).toHaveBeenCalledTimes(1));
  });

  it("stores the missing routes of the ads found in the database", async () => {
    const { service, missingService } = setupBatch([1, 2]);

    await service.applyBatch({
      prices: [
        { id: 1, prices: [price(1)], missingRouteIds: [3, 4] },
        { id: 2, prices: [] },
        { id: 5, prices: [], missingRouteIds: [3] },
      ],
      deleted: [],
    });

    expect(missingService.store).toHaveBeenCalledWith([
      { id: 1, routeIds: [3, 4] },
      { id: 2, routeIds: [] },
    ]);
  });

  it("logs a failed store of missing routes and still applies the batch", async () => {
    const { service, missingService, counter } = setupBatch([1, 2]);
    const error = new Error("FK");
    missingService.store.mockRejectedValue(error);

    const result = await service.applyBatch({
      prices: [
        { id: 1, prices: [price(1)], missingRouteIds: [3] },
        { id: 2, prices: [price(2)] },
      ],
      deleted: [],
    });

    expect(result).toEqual({ prices: 2, deleted: 0 });
    expect(counter.increment).toHaveBeenCalledTimes(2);
    expect(unitLogger().error).toHaveBeenCalledWith(
      "AmazonAdService",
      "Storing the missing routes of ads failed",
      { error, adIds: [1] }
    );
  });

  it("warns about a batch that took over 10 s", async () => {
    const { service } = setupBatch([1]);
    const now = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValue(10_001);

    await service.applyBatch({ prices: [{ id: 1, prices: [price(1), price(1, 2)] }], deleted: [7] }, "key");
    now.mockRestore();

    expect(unitLogger().warn).toHaveBeenCalledWith(
      "AmazonAdService",
      "Batch of 1 ads took 10001 ms",
      { ads: 1, prices: 2, deleted: 1, durationMs: 10_001, key: "key", queuedAnomalyChecks: 0 }
    );
  });

  it("does not warn about a batch of 10 s", async () => {
    const { service } = setupBatch([]);
    const now = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValue(10_000);

    await service.applyBatch({ prices: [], deleted: [7] });
    now.mockRestore();

    expect(unitLogger().warn).not.toHaveBeenCalled();
  });
});

describe("AmazonAdScrapeResultService.applyBatch per ad", () => {
  const price = (countryId: number, value = 1) => ({ value, countryId, shippedByAmazon: true });

  it("stores the prices under the id of their item, counts ad_scraped and checks anomalies", async () => {
    const { service, repository, priceService, counter, anomalyManager, priceMapper, listingPrices } = setup();
    const ad = buildAd({ id: 9 });
    repository.getByIds.mockResolvedValue([ad]);
    const countryPrices = [[buildPrice(), buildPrice()], [buildPrice()]];
    priceService.getComparisonByAd.mockResolvedValue(countryPrices);

    await service.applyBatch({ prices: [{ id: 9, prices: [{ ...price(1), adId: 5 }, price(2, 2)] }], deleted: [] });

    expect(priceService.store).toHaveBeenCalledWith([
      { ...price(1), adId: 9 },
      { ...price(2, 2), adId: 9 },
    ]);
    expect(counter.increment).toHaveBeenCalledWith("ad_scraped", "amazon", [1, 2]);
    await vi.waitFor(() => expect(anomalyManager.check).toHaveBeenCalledWith(ad, listingPrices));
    expect(priceService.getComparisonByAd).toHaveBeenCalledWith(9);
    expect(priceMapper.toListingPrices).toHaveBeenCalledWith(ad.asin, countryPrices, [1, 2]);
  });

  it("logs a failed anomaly check", async () => {
    const { service, repository, priceService } = setup();
    repository.getByIds.mockResolvedValue([buildAd({ id: 9, asin: "B0FAIL" })]);
    const error = new Error("db down");
    priceService.getComparisonByAd.mockRejectedValue(error);

    await service.applyBatch({ prices: [{ id: 9, prices: [price(3)] }], deleted: [] });

    await vi.waitFor(() =>
      expect(unitLogger().error).toHaveBeenCalledWith(
        "AnomalyCheckQueue",
        "Anomaly check failed",
        { error, adId: 9, asin: "B0FAIL", scrapedCountryIds: [3] }
      )
    );
  });

  it("logs the invalid results and applies the rest", async () => {
    const { service, repository, priceService } = setup();
    repository.getByIds.mockResolvedValue([buildAd({ id: 9 })]);

    const result = await service.applyBatch({ prices: [{ id: 9, prices: [price(1)] }, { id: "x" }], deleted: [] }, "key");

    expect(result).toEqual({ prices: 1, deleted: 0 });
    expect(priceService.store).toHaveBeenCalledTimes(1);
    expect(unitLogger().warn).toHaveBeenCalledWith("AmazonAdService", "Skipped 1 invalid results of a batch", {
      skipped: [{ id: "x" }],
      key: "key",
    });
  });
});

describe("AmazonAdScrapeResultService defaults", () => {
  it("defaults to the country outlier and price drop managers", () => {
    new AmazonAdScrapeResultService();

    expect(AnomalyManager).toHaveBeenCalledWith([
      expect.any(CountryOutlierManager),
      expect.any(PriceDropManager),
    ]);
  });
});
