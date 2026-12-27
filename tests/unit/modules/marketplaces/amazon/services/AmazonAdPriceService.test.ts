import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { deferred, unitLogger } from "../../../../../support/fakes";
import { AmazonAdPriceService } from "@/modules/marketplaces/amazon/services/AmazonAdPriceService";
import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";

const setup = () => {
  const repository = {
    getComparisonByAd: vi.fn().mockResolvedValue([]),
    getLatestByAds: vi.fn().mockResolvedValue([]),
    touch: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockResolvedValue({}),
    createMany: vi.fn().mockResolvedValue(1),
    deleteOlderThan: vi.fn().mockResolvedValue(3),
  };
  const service = new AmazonAdPriceService(
    repository as unknown as AmazonAdPriceRepository
  );
  return { service, repository };
};

describe("AmazonAdPriceService", () => {
  it("delegates getComparisonByAd", async () => {
    const { service, repository } = setup();
    await service.getComparisonByAd(1);
    expect(repository.getComparisonByAd).toHaveBeenCalledWith(1);
  });

  it("delegates deleteOlderThan", async () => {
    const { service, repository } = setup();
    const date = new Date(5);

    expect(await service.deleteOlderThan(date)).toBe(3);
    expect(repository.deleteOlderThan).toHaveBeenCalledWith(date);
  });

  it("wires creatable to the repository", async () => {
    const { service, repository } = setup();

    await service.creatable.create({
      value: 5,
      adId: 1,
      countryId: 2,
      shippedByAmazon: true,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 5,
        ad: { connect: { id: 1 } },
        country: { connect: { countryId: 2 } },
        createdAt: expect.any(Date),
      })
    );
  });

  it("maps the prices for createMany", async () => {
    const { service, repository } = setup();

    await service.createMany([{ value: 5, adId: 1, countryId: 2, shippedByAmazon: true }]);

    expect(repository.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ value: 5, adId: 1, countryId: 2, createdAt: expect.any(Date) }),
    ]);
  });
});

describe("AmazonAdPriceService.store", () => {
  const price = (adId: number, countryId = 1) => ({ value: 1, adId, countryId, shippedByAmazon: true });

  const latest = (adId: number, value: string, shippedByAmazon: number | boolean = 1, countryId = 1) => ({
    adId,
    countryId,
    value: new Prisma.Decimal(value),
    shippedByAmazon,
    createdAt: new Date(adId * 1000),
  });

  it("stores all prices with one INSERT", async () => {
    const { service, repository } = setup();

    await service.store([price(1), price(2)]);

    expect(repository.getLatestByAds).toHaveBeenCalledWith([1, 2]);
    expect(repository.createMany).toHaveBeenCalledTimes(1);
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.touch).not.toHaveBeenCalled();
  });

  it("does nothing without prices", async () => {
    const { service, repository } = setup();

    await service.store([]);

    expect(repository.getLatestByAds).not.toHaveBeenCalled();
    expect(repository.createMany).not.toHaveBeenCalled();
  });

  it("marks a price equal to the newest stored one as seen instead of inserting it", async () => {
    const { service, repository } = setup();
    repository.getLatestByAds.mockResolvedValue([latest(1, "1.00"), latest(2, "1.00", 1, 2)]);

    await service.store([price(1), price(2)]);

    expect(repository.touch).toHaveBeenCalledWith([latest(1, "1.00")], expect.any(Date));
    expect(repository.createMany).toHaveBeenCalledWith([expect.objectContaining({ adId: 2, countryId: 1 })]);
  });

  it("compares the value rounded to 2 decimal places", async () => {
    const { service, repository } = setup();
    repository.getLatestByAds.mockResolvedValue([latest(1, "10.01")]);

    await service.store([{ ...price(1), value: 10.005 }]);

    expect(repository.touch).toHaveBeenCalledTimes(1);
    expect(repository.createMany).not.toHaveBeenCalled();
  });

  it.each([
    ["value", { value: 2 }, 1],
    ["shippedByAmazon", { shippedByAmazon: false }, true],
  ])("inserts a price whose %s changed", async (_f, change, shipped) => {
    const { service, repository } = setup();
    repository.getLatestByAds.mockResolvedValue([latest(1, "1", shipped)]);

    await service.store([{ ...price(1), ...change }]);

    expect(repository.touch).not.toHaveBeenCalled();
    expect(repository.createMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["code", { code: "P2024" }],
    ["errorCode", { errorCode: "P1001" }],
  ])("rejects without storing one by one when the database cannot be reached (%s)", async (_f, fields) => {
    const { service, repository } = setup();
    const error = Object.assign(new Error("pool"), fields);
    repository.createMany.mockRejectedValueOnce(error);

    await expect(service.store([price(1)])).rejects.toBe(error);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("stores only the changed prices one by one", async () => {
    const { service, repository } = setup();
    repository.getLatestByAds.mockResolvedValue([latest(1, "1")]);
    repository.createMany.mockRejectedValue(new Error("FK"));

    await service.store([price(1), price(2)]);

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ ad: { connect: { id: 2 } } }));
  });

  it("warns when every price was stored one by one", async () => {
    const { service, repository } = setup();
    const error = new Error("FK");
    repository.createMany.mockRejectedValue(error);

    await service.store([price(1), price(1, 2), price(2)]);

    expect(repository.create).toHaveBeenCalledTimes(3);
    expect(unitLogger().error).not.toHaveBeenCalled();
    expect(unitLogger().warn).toHaveBeenCalledWith(
      "AmazonAdPriceService",
      "Batch insert of 3 prices failed, 0 of them were not stored one by one",
      { error, prices: 3, failed: 0, failedAdIds: [], failedError: undefined }
    );
  });

  it("logs one error with the prices that were not stored", async () => {
    const { service, repository } = setup();
    const error = new Error("FK");
    const first = new Error("row 1");
    repository.createMany.mockRejectedValue(error);
    repository.create
      .mockRejectedValueOnce(first)
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("row 2"));

    await service.store([price(1), price(1, 2), price(2)]);

    expect(unitLogger().error).toHaveBeenCalledTimes(1);
    expect(unitLogger().error).toHaveBeenCalledWith(
      "AmazonAdPriceService",
      "Batch insert of 3 prices failed, 2 of them were not stored one by one",
      { error, prices: 3, failed: 2, failedAdIds: [1, 2], failedError: first }
    );
  });

  it("stores the prices of one ad after another", async () => {
    const { service, repository } = setup();
    repository.createMany.mockRejectedValue(new Error("FK"));
    const firstAd = deferred<object>();
    repository.create.mockReturnValueOnce(firstAd.promise).mockResolvedValue({});

    const result = service.store([price(1), price(2)]);
    await vi.waitFor(() => expect(repository.create).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(repository.create).toHaveBeenCalledTimes(1);

    firstAd.resolve({});
    await result;
    expect(repository.create).toHaveBeenCalledTimes(2);
  });
});
