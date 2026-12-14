import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";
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
    const { repository, $executeRaw } = setup();
    $executeRaw.mockResolvedValueOnce(2).mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    const date = new Date(5);

    expect(await repository.deleteOlderThan(date, 2)).toBe(5);

    expect($executeRaw).toHaveBeenCalledTimes(3);
    const [query] = $executeRaw.mock.calls[0];
    expect(query.sql).toBe("DELETE FROM AmazonAdPrice WHERE createdAt < ? LIMIT ?");
    expect(query.values).toEqual([date, 2]);
  });
});
