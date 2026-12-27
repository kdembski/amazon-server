import _ from "lodash";
import { Prisma } from "@prisma/client";
import { AmazonAdPriceCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdPriceCreateMapper";
import { AmazonAdPriceRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdPriceRepository";
import { AmazonAdPriceCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { AmazonAdLatestPriceRow } from "@/modules/marketplaces/amazon/types/amazon-ad-latest-price-row.types";
import { CreatableService } from "@/shared/crud/services/CreatableService";
import { isDatabaseUnavailable } from "@/shared/http/helpers/is-database-unavailable";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const VALUE_DECIMALS = 2;

interface FailedPrice {
  price: AmazonAdPriceCreateDto;
  error: unknown;
}

export class AmazonAdPriceService {
  private repository;
  private createMapper;
  private logger;
  creatable;

  constructor(
    repository = new AmazonAdPriceRepository(),
    createMapper = new AmazonAdPriceCreateMapper(),
    creatable = new CreatableService(repository, createMapper),
    logger = SystemLogService.getInstance()
  ) {
    this.repository = repository;
    this.createMapper = createMapper;
    this.creatable = creatable;
    this.logger = logger;
  }

  getComparisonByAd(adId: number) {
    return this.repository.getComparisonByAd(adId);
  }

  // A price equal to the newest stored one of its ad and country only marks that one as seen again, the others are
  // inserted. A database that cannot be reached rejects, so the scraper sends the batch again.
  async store(prices: AmazonAdPriceCreateDto[]) {
    if (!prices.length) return;

    const latest = await this.repository.getLatestByAds(_.uniq(prices.map((price) => price.adId)));
    const latestByKey = new Map(latest.map((row) => [this.getKey(row), row]));
    const [seen, changed] = _.partition(prices, (price) => this.isUnchanged(price, latestByKey.get(this.getKey(price))));

    if (seen.length) {
      const keys = seen.map((price) => latestByKey.get(this.getKey(price))!);
      await this.repository.touch(keys, this.createMapper.getTimestamp());
    }
    if (changed.length) await this.insert(changed);
  }

  deleteOlderThan(date: Date) {
    return this.repository.deleteOlderThan(date);
  }

  private getKey({ adId, countryId }: { adId: number; countryId: number }) {
    return `${adId}:${countryId}`;
  }

  // The column rounds to 2 decimal places, so a value is compared as it would be stored
  private isUnchanged(price: AmazonAdPriceCreateDto, latest?: AmazonAdLatestPriceRow) {
    return (
      !!latest &&
      Boolean(latest.shippedByAmazon) === (price.shippedByAmazon === true) &&
      new Prisma.Decimal(price.value).toDecimalPlaces(VALUE_DECIMALS).equals(latest.value)
    );
  }

  // After a row error the valid prices are stored one by one
  private async insert(prices: AmazonAdPriceCreateDto[]) {
    try {
      await this.createMany(prices);
    } catch (error) {
      if (isDatabaseUnavailable(error)) throw error;
      await this.createOneByOne(prices, error);
    }
  }

  // One INSERT for all prices; fails as a whole when any row is invalid
  private createMany(dtos: AmazonAdPriceCreateDto[]) {
    return this.repository.createMany(
      dtos.map((dto) => this.createMapper.toCreateManyInput(dto))
    );
  }

  // Stores the valid prices of an INSERT that failed as a whole, one ad after another
  private async createOneByOne(prices: AmazonAdPriceCreateDto[], batchError: unknown) {
    const failed: FailedPrice[] = [];
    for (const adPrices of Object.values(_.groupBy(prices, "adId"))) {
      const results = await Promise.allSettled(adPrices.map((price) => this.creatable.create(price)));
      results.forEach((result, index) => {
        if (result.status === "rejected") {
          failed.push({ price: adPrices[index], error: result.reason });
        }
      });
    }

    this.logBatchFailure(prices, failed, batchError);
  }

  private logBatchFailure(prices: AmazonAdPriceCreateDto[], failed: FailedPrice[], batchError: unknown) {
    const message = `Batch insert of ${prices.length} prices failed, ${failed.length} of them were not stored one by one`;
    const context = {
      error: batchError,
      prices: prices.length,
      failed: failed.length,
      failedAdIds: _.uniq(failed.map(({ price }) => price.adId)),
      failedError: failed[0]?.error,
    };
    if (failed.length) this.logger.error("AmazonAdPriceService", message, context);
    else this.logger.warn("AmazonAdPriceService", message, context);
  }
}
