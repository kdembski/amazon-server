import { BatchDeleter } from "@/shared/crud/repositories/BatchDeleter";
import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";
import { AmazonAdRecentPriceRow } from "@/modules/marketplaces/amazon/types/amazon-ad-recent-price-row";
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
  // primary key (adId, countryId, createdAt).
  async getComparisonByAd(adId: number) {
    const rows = await this.prisma.$queryRaw<AmazonAdRecentPriceRow[]>`
      SELECT p.adId, p.countryId, p.value, p.shippedByAmazon, p.createdAt,
        ac.tld, ac.active, c.name AS countryName, c.code AS countryCode, c.currencyId,
        cu.name AS currencyName, cu.code AS currencyCode, cu.symbol AS currencySymbol,
        cu.createdAt AS currencyCreatedAt, cu.updatedAt AS currencyUpdatedAt
      FROM AmazonCountry ac
      JOIN Country c ON c.id = ac.countryId
      JOIN Currency cu ON cu.id = c.currencyId
      CROSS JOIN LATERAL (
        (SELECT adId, countryId, value, shippedByAmazon, createdAt FROM AmazonAdPrice
          WHERE adId = ${adId} AND countryId = ac.countryId
          ORDER BY createdAt DESC LIMIT 1)
        UNION ALL
        (SELECT adId, countryId, value, shippedByAmazon, createdAt FROM AmazonAdPrice
          WHERE adId = ${adId} AND countryId = ac.countryId
            AND createdAt < (
              SELECT MAX(createdAt) FROM AmazonAdPrice WHERE adId = ${adId} AND countryId = ac.countryId
            )
          ORDER BY value, createdAt DESC LIMIT 1)
      ) p
      ORDER BY p.createdAt DESC`;
    return this.recentPriceMapper.toCountryGroups(rows);
  }

  create(data: Prisma.AmazonAdPriceCreateInput) {
    return this.delegate.create({ data });
  }

  async createMany(data: Prisma.AmazonAdPriceCreateManyInput[]) {
    const { count } = await this.delegate.createMany({ data });
    return count;
  }

  deleteOlderThan(date: Date, batchSize = 10_000) {
    return this.batchDeleter.deleteOlderThan("AmazonAdPrice", "createdAt", date, batchSize);
  }
}
