import { describe, expect, it } from "vitest";
import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";
import { BatchDeleter } from "@/shared/common/repositories/BatchDeleter";
import { FIXED_DATE } from "../../../../../support/factories";
import { prisma } from "../../../../../support/integration/db";
import { seedAd, seedAmazonCountry, seedCountry, seedPrice } from "../../../../../support/integration/seed";

const repository = new AmazonAdPriceRepository(prisma);
const minute = (n: number) => new Date(FIXED_DATE.getTime() + n * 60_000);

describe("AmazonAdPriceRepository (MySQL)", () => {
  it("getComparisonByAd returns the newest and the lowest older price per country", async () => {
    const ad = await seedAd();
    const pl = await seedCountry({ code: "pl" });
    const de = await seedCountry({ code: "de" });
    const se = await seedCountry({ code: "se" });
    await seedAmazonCountry({ countryId: pl.id, tld: "pl", active: false });
    await seedAmazonCountry({ countryId: de.id });
    await seedAmazonCountry({ countryId: se.id });
    const rows: [number, number, number, boolean][] = [
      [se.id, 30, 1, true],
      [pl.id, 50, 1, true],
      [pl.id, 5, 2, false],
      [de.id, 20, 3, true],
      [pl.id, 40, 3, true],
      [pl.id, 60, 4, true],
      [de.id, 21, 5, true],
      [pl.id, 45, 6, true],
    ];
    for (const [countryId, value, at, shippedByAmazon] of rows) {
      await seedPrice({ adId: ad.id, countryId, value, shippedByAmazon, createdAt: minute(at) });
    }

    const groups = await repository.getComparisonByAd(ad.id);

    expect(groups.map((group) => group.map((p) => p.value.toNumber()))).toEqual([
      [45, 5],
      [21, 20],
      [30],
    ]);
    expect(groups[0][0].country).toMatchObject({
      tld: "pl",
      active: false,
      country: {
        id: pl.id,
        code: "pl",
        currencyId: pl.currencyId,
        currency: { id: pl.currencyId },
      },
    });
    for (const price of groups.flat()) {
      expect(price).not.toHaveProperty("id");
    }
  });

  it("getComparisonByAd ignores other ads", async () => {
    const ad = await seedAd();
    const otherAd = await seedAd();
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId, value: 1, createdAt: minute(1) });
    await seedPrice({ adId: otherAd.id, countryId, value: 3, createdAt: minute(0) });

    const groups = await repository.getComparisonByAd(ad.id);

    expect(groups.map((group) => group.map((p) => p.value.toNumber()))).toEqual([[1]]);
  });

  it("getComparisonByAd never returns the newest price as the lowest older one", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    for (const [value, at] of [[10, 1], [30, 2], [5, 3]]) {
      await seedPrice({ adId: ad.id, countryId, value, createdAt: minute(at) });
    }

    const groups = await repository.getComparisonByAd(ad.id);

    expect(groups.map((group) => group.map((p) => p.value.toNumber()))).toEqual([[5, 10]]);
  });

  it("getComparisonByAd returns the last seen of several equal lowest prices", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    for (const [value, at] of [[10, 1], [10, 3], [20, 4], [10, 2], [30, 5]]) {
      await seedPrice({ adId: ad.id, countryId, value, createdAt: minute(at) });
    }

    const groups = await repository.getComparisonByAd(ad.id);

    expect(groups.map((group) => group.map((p) => p.value.toNumber()))).toEqual([[30, 10]]);
    expect(groups[0][1].createdAt).toEqual(minute(3));
  });

  it("getComparisonByAd counts the newest price as an older one once it was seen again, dated when last seen", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId, value: 10, createdAt: minute(1), lastSeenAt: minute(2) });
    await seedPrice({ adId: ad.id, countryId, value: 5, createdAt: minute(3), lastSeenAt: minute(3) });

    const fresh = await repository.getComparisonByAd(ad.id);
    expect(fresh[0].map((p) => [p.value.toNumber(), p.createdAt])).toEqual([[5, minute(3)], [10, minute(2)]]);

    await repository.touch([{ adId: ad.id, countryId, createdAt: minute(3) }], minute(4));
    const seen = await repository.getComparisonByAd(ad.id);
    expect(seen[0].map((p) => [p.value.toNumber(), p.createdAt])).toEqual([[5, minute(4)], [5, minute(4)]]);
  });

  it("getLatestByAds returns the newest price of every country of the given ads", async () => {
    const ad = await seedAd();
    const other = await seedAd();
    const pl = await seedAmazonCountry();
    const de = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId: pl.countryId, value: 1, createdAt: minute(1) });
    await seedPrice({ adId: ad.id, countryId: pl.countryId, value: 2, shippedByAmazon: false, createdAt: minute(2) });
    await seedPrice({ adId: ad.id, countryId: de.countryId, value: 3, createdAt: minute(1) });
    await seedPrice({ adId: other.id, countryId: pl.countryId, value: 4, createdAt: minute(5) });

    const rows = await repository.getLatestByAds([ad.id]);

    expect(
      rows
        .map((row) => [row.countryId, row.value.toNumber(), Boolean(row.shippedByAmazon), row.createdAt])
        .sort((a, b) => Number(a[0]) - Number(b[0]))
    ).toEqual(
      [
        [pl.countryId, 2, false, minute(2)],
        [de.countryId, 3, true, minute(1)],
      ].sort((a, b) => Number(a[0]) - Number(b[0]))
    );
  });

  it("touch updates lastSeenAt of only the given prices", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId, createdAt: minute(1), lastSeenAt: minute(1) });
    await seedPrice({ adId: ad.id, countryId, createdAt: minute(2), lastSeenAt: minute(2) });

    expect(await repository.touch([{ adId: ad.id, countryId, createdAt: minute(2) }], minute(9))).toBe(1);

    const prices = await prisma.amazonAdPrice.findMany({ orderBy: { createdAt: "asc" } });
    expect(prices.map((p) => p.lastSeenAt)).toEqual([minute(1), minute(9)]);
  });

  it("stores Decimal(9,2) exactly and rounds extra fractional digits", async () => {
    await seedPrice({ value: "1234567.89", createdAt: minute(0) });
    await seedPrice({ value: "10.005", createdAt: minute(1) });

    const prices = await prisma.amazonAdPrice.findMany({ orderBy: { createdAt: "asc" } });
    expect(prices.map((price) => price.value.toString())).toEqual(["1234567.89", "10.01"]);
  });

  it("createMany stores all prices, or none when a row is invalid", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    const price = { adId: ad.id, countryId, value: 5, shippedByAmazon: true, createdAt: FIXED_DATE };

    expect(await repository.createMany([price, { ...price, value: 6, createdAt: minute(1) }])).toBe(2);
    await expect(
      repository.createMany([{ ...price, createdAt: minute(2) }, { ...price, countryId: 999 }])
    ).rejects.toMatchObject({ code: "P2003" });

    expect(await prisma.amazonAdPrice.count()).toBe(2);
  });

  it("rejects a second price with the same ad, country and createdAt", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    const price = { adId: ad.id, countryId, value: 5, shippedByAmazon: true, createdAt: FIXED_DATE };

    await repository.createMany([price]);
    await expect(repository.createMany([{ ...price, value: 6 }])).rejects.toMatchObject({ code: "P2002" });

    const prices = await prisma.amazonAdPrice.findMany();
    expect(prices.map((row) => row.value.toNumber())).toEqual([5]);
  });

  it("deleteOlderThan removes rows strictly before the date across batches", async () => {
    const repository = new AmazonAdPriceRepository(prisma, undefined, new BatchDeleter(prisma, 2));
    await seedPrice({ createdAt: minute(0) });
    await seedPrice({ createdAt: minute(1) });
    await seedPrice({ createdAt: minute(2) });
    await seedPrice({ createdAt: minute(3) });
    await seedPrice({ createdAt: minute(4) });

    expect(await repository.deleteOlderThan(minute(3))).toBe(3);
    const remaining = await prisma.amazonAdPrice.findMany({ orderBy: { createdAt: "asc" } });
    expect(remaining.map((r) => r.createdAt)).toEqual([minute(3), minute(4)]);
  });

  it("deleteOlderThan keeps old prices seen again after the date", async () => {
    await seedPrice({ createdAt: minute(0), lastSeenAt: minute(1) });
    await seedPrice({ createdAt: minute(1), lastSeenAt: minute(5) });

    expect(await repository.deleteOlderThan(minute(3))).toBe(1);
    const remaining = await prisma.amazonAdPrice.findMany();
    expect(remaining.map((r) => r.createdAt)).toEqual([minute(1)]);
  });
});
