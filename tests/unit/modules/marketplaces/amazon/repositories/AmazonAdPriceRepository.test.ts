import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";
import { BatchDeleter } from "@/shared/common/repositories/BatchDeleter";
import { AmazonAdRecentPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdRecentPriceMapper";
import { buildPrice } from "../../../../../support/factories";
import { fakePrisma } from "../../../../../support/fakes";

const setup = () => {
  const db = fakePrisma();
  return {
    repository: new AmazonAdPriceRepository(db.prisma),
    delegate: db.amazonAdPrice,
    $queryRaw: db.$queryRaw,
    $executeRaw: db.$executeRaw,
  };
};

describe("AmazonAdPriceRepository", () => {
  it("getComparisonByAd queries the ad and returns the rows grouped by the mapper", async () => {
    const db = fakePrisma();
    const groups = [[buildPrice()]];
    const mapper = { toCountryGroups: vi.fn().mockReturnValue(groups) };
    const repository = new AmazonAdPriceRepository(
      db.prisma,
      mapper as unknown as AmazonAdRecentPriceMapper
    );
    const rows = [{ adId: 9 }];
    db.$queryRaw.mockResolvedValue(rows);

    expect(await repository.getComparisonByAd(9)).toBe(groups);

    const [, ...values] = db.$queryRaw.mock.calls[0];
    expect(values).toEqual([9, 9, 9]);
    expect(mapper.toCountryGroups).toHaveBeenCalledWith(rows);
  });

  it("getLatestByAds queries the newest price of every country of the ads", async () => {
    const { repository, $queryRaw } = setup();
    const rows = [{ adId: 1 }];
    $queryRaw.mockResolvedValue(rows);

    expect(await repository.getLatestByAds([1, 2])).toBe(rows);

    const [strings, ...values] = $queryRaw.mock.calls[0];
    expect(strings.join("?")).toContain("WHERE adId IN (?)");
    expect(values[0].values).toEqual([1, 2]);
  });

  it("touch sets lastSeenAt of the prices given by their primary key", async () => {
    const { repository, $executeRaw } = setup();
    $executeRaw.mockResolvedValue(2);
    const seenAt = new Date(9);
    const keys = [
      { adId: 1, countryId: 2, createdAt: new Date(3) },
      { adId: 4, countryId: 5, createdAt: new Date(6) },
    ];

    expect(await repository.touch(keys, seenAt)).toBe(2);

    const [strings, seenAtValue, tuples] = $executeRaw.mock.calls[0];
    expect(strings.join("?")).toContain("WHERE (adId, countryId, createdAt) IN (?)");
    expect(seenAtValue).toBe(seenAt);
    expect(tuples.sql).toBe("(?, ?, ?),(?, ?, ?)");
    expect(tuples.values).toEqual([1, 2, new Date(3), 4, 5, new Date(6)]);
  });

  it("create delegates to prisma", async () => {
    const { repository, delegate } = setup();
    const data = { value: 1 } as Prisma.AmazonAdPriceCreateInput;

    await repository.create(data);

    expect(delegate.create).toHaveBeenCalledWith({ data });
  });

  it("createMany inserts the prices and returns their count", async () => {
    const { repository, delegate } = setup();
    const prices = [{ adId: 1, countryId: 2, value: 3 }] as Prisma.AmazonAdPriceCreateManyInput[];
    delegate.createMany.mockResolvedValue({ count: 1 });

    expect(await repository.createMany(prices)).toBe(1);
    expect(delegate.createMany).toHaveBeenCalledWith({ data: prices });
  });

  it("deletes prices older than a date in batches until a batch comes back short", async () => {
    const db = fakePrisma();
    const repository = new AmazonAdPriceRepository(db.prisma, undefined, new BatchDeleter(db.prisma, 2));
    const { $executeRaw } = db;
    $executeRaw.mockResolvedValueOnce(2).mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    const date = new Date(5);

    expect(await repository.deleteOlderThan(date)).toBe(5);

    expect($executeRaw).toHaveBeenCalledTimes(3);
    const [query] = $executeRaw.mock.calls[0];
    expect(query.sql).toBe(
      "DELETE FROM AmazonAdPrice WHERE createdAt < ? AND (lastSeenAt IS NULL OR lastSeenAt < ?) LIMIT ?"
    );
    expect(query.values).toEqual([date, date, 2]);
  });
});
