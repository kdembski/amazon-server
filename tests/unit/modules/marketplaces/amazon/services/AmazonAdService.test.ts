import { describe, expect, it, vi } from "vitest";
import { AmazonAdService } from "@/modules/marketplaces/amazon/services/AmazonAdService";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdCategoryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdCategoryRepository";
import { fakeActivityCountService } from "../../../../../support/fakes";

const setup = () => {
  const repository = {
    getAll: vi.fn().mockResolvedValue([]),
    getCount: vi.fn().mockResolvedValue(0),
    createMany: vi.fn().mockResolvedValue(2),
  };
  const categoryRepository = {
    upsertByName: vi.fn(async ({ name }: { name: string }) => ({ id: name === "Books" ? 7 : 8 })),
  };
  const counter = fakeActivityCountService();
  const service = new AmazonAdService(
    repository as unknown as AmazonAdRepository,
    categoryRepository as unknown as AmazonAdCategoryRepository,
    counter.service
  );

  return { service, repository, counter };
};

describe("AmazonAdService delegation", () => {
  it("delegates getAll and getCount", async () => {
    const { service, repository } = setup();
    const from = new Date(1);
    const to = new Date(2);

    await service.getAll();
    await service.getCount(from, to);

    expect(repository.getAll).toHaveBeenCalled();
    expect(repository.getCount).toHaveBeenCalledWith(from, to);
  });
});

describe("AmazonAdService.createMany", () => {
  it("stores the ads under their categories and counts the created ones", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-04T10:00:00Z") });
    const { service, repository, counter } = setup();
    const ad = (asin: string, categoryName: string) => {
      return { asin, name: `n-${asin}`, image: "i", categoryName };
    };

    expect(await service.createMany([ad("A", "Books"), ad("B", "Toys"), ad("C", "Books")])).toEqual({
      count: 2,
    });

    const now = new Date("2026-11-04T10:00:00Z");
    expect(repository.createMany).toHaveBeenCalledWith(
      [
        ["A", 7],
        ["B", 8],
        ["C", 7],
      ].map(([asin, categoryId]) => ({
        asin,
        name: `n-${asin}`,
        image: "i",
        excluded: null,
        categoryId,
        createdAt: now,
        updatedAt: now,
      }))
    );
    expect(counter.incrementBy).toHaveBeenCalledWith("ad_created", "amazon", 2);
    vi.useRealTimers();
  });
});
