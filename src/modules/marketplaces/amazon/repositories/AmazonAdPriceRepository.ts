import { BatchDeleter } from "@/shared/common/repositories/BatchDeleter";
import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";
import { AmazonAdRecentPriceRow } from "@/modules/marketplaces/amazon/types/amazon-ad-recent-price-row.types";
import { AmazonAdLatestPriceRow } from "@/modules/marketplaces/amazon/types/amazon-ad-latest-price-row.types";
import { AmazonAdRecentPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdRecentPriceMapper";

export class AmazonAdPriceRepository {
  private batchDeleter;
  private delegate;
  private prisma;
  private recentPriceMapper;

  constructor(
    prisma = PrismaClient.getInstance(),
    recentPriceMapper = new AmazonAdRecentPriceMapper(),
    batchDeleter = new BatchDeleter(prisma)
  ) {
    this.batchDeleter = batchDeleter;
    this.delegate = prisma.amazonAdPrice;
    this.prisma = prisma;
    this.recentPriceMapper = recentPriceMapper;
  }

  // Per country the newest price and the last seen lowest older one, newest first; each LATERAL part reads the
  // primary key (adId, countryId, createdAt). The newest price counts as an older one too once a scrape before the
  // current one saw it (lastSeenAt > createdAt). createdAt of the returned prices is when they were last seen.
  async getComparisonByAd(adId: number) {
    const rows = await this.prisma.$queryRaw<AmazonAdRecentPriceRow[]>`
      SELECT p.adId, p.countryId, p.value, p.shippedByAmazon, COALESCE(p.lastSeenAt, p.createdAt) AS createdAt,
        ac.tld, ac.active, c.name AS countryName, c.code AS countryCode, c.currencyId,
        cu.name AS currencyName, cu.code AS currencyCode, cu.symbol AS currencySymbol,
        cu.createdAt AS currencyCreatedAt, cu.updatedAt AS currencyUpdatedAt
      FROM AmazonCountry ac
      JOIN Country c ON c.id = ac.countryId
      JOIN Currency cu ON cu.id = c.currencyId
      CROSS JOIN LATERAL (
        (SELECT adId, countryId, value, shippedByAmazon, createdAt, lastSeenAt FROM AmazonAdPrice
          WHERE adId = ${adId} AND countryId = ac.countryId
          ORDER BY createdAt DESC LIMIT 1)
        UNION ALL
        (SELECT adId, countryId, value, shippedByAmazon, createdAt, lastSeenAt FROM AmazonAdPrice
          WHERE adId = ${adId} AND countryId = ac.countryId
            AND (lastSeenAt > createdAt OR createdAt < (
              SELECT MAX(createdAt) FROM AmazonAdPrice WHERE adId = ${adId} AND countryId = ac.countryId
            ))
          ORDER BY value, COALESCE(lastSeenAt, createdAt) DESC LIMIT 1)
      ) p
      ORDER BY COALESCE(p.lastSeenAt, p.createdAt) DESC, p.createdAt DESC`;
    return this.recentPriceMapper.toCountryGroups(rows);
  }

  // The newest price of every country of the ads
  getLatestByAds(adIds: number[]) {
    return this.prisma.$queryRaw<AmazonAdLatestPriceRow[]>`
      SELECT p.adId, p.countryId, p.value, p.shippedByAmazon, p.createdAt
      FROM AmazonAdPrice p
      JOIN (
        SELECT adId, countryId, MAX(createdAt) AS createdAt FROM AmazonAdPrice
        WHERE adId IN (${Prisma.join(adIds)})
        GROUP BY adId, countryId
      ) latest USING (adId, countryId, createdAt)`;
  }

  // Marks the prices, given by their primary key, as seen again
  async touch(keys: Pick<AmazonAdLatestPriceRow, "adId" | "countryId" | "createdAt">[], lastSeenAt: Date) {
    const tuples = keys.map(({ adId, countryId, createdAt }) => Prisma.sql`(${adId}, ${countryId}, ${createdAt})`);
    return this.prisma.$executeRaw`
      UPDATE AmazonAdPrice SET lastSeenAt = ${lastSeenAt}
      WHERE (adId, countryId, createdAt) IN (${Prisma.join(tuples)})`;
  }

  create(data: Prisma.AmazonAdPriceCreateInput) {
    return this.delegate.create({ data });
  }

  async createMany(data: Prisma.AmazonAdPriceCreateManyInput[]) {
    const { count } = await this.delegate.createMany({ data });
    return count;
  }

  deleteOlderThan(date: Date, batchSize = 10_000) {
    // shortcut: rows still seen after the date stay in the createdAt range every batch scans; add an index on
    // lastSeenAt if the cleanup slows down once prices older than the retention exist (from 2027-04)
    return this.batchDeleter.deleteOlderThan("AmazonAdPrice", "createdAt", date, batchSize, "lastSeenAt");
  }
}
