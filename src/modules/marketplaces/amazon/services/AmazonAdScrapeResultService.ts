import _ from "lodash";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdPriceService } from "@/modules/marketplaces/amazon/services/AmazonAdPriceService";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { AnomalyCheckQueue } from "@/modules/anomalies/shared/AnomalyCheckQueue";
import { AnomalyManager } from "@/modules/anomalies/shared/AnomalyManager";
import { CountryOutlierManager } from "@/modules/anomalies/country-outlier/CountryOutlierManager";
import { PriceDropManager } from "@/modules/anomalies/price-drop/PriceDropManager";
import { AmazonAdListingPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdListingPriceMapper";
import { AmazonCountryOutlierReporter } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierReporter";
import { AmazonPriceDropReporter } from "@/modules/marketplaces/amazon/services/AmazonPriceDropReporter";
import { AmazonAdMissingService } from "@/modules/marketplaces/amazon/services/AmazonAdMissingService";
import { AmazonAdBatchValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdBatchValidator";
import {
  AmazonAdBatchDto,
  AmazonAdBatchPriceDto,
  AmazonAdSelectDto,
} from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { IdempotencyCache } from "@/shared/http/IdempotencyCache";

const SLOW_BATCH_MS = 10_000;
// SystemLog rows of these messages have always had this source
const LOG_SOURCE = "AmazonAdService";

// Applies the results the scrapers send: prices, missing routes and deleted ads
export class AmazonAdScrapeResultService {
  private repository;
  private priceService;
  private missingService;
  private activityCountService;
  private anomalyCheckQueue;
  private priceMapper;
  private idempotencyCache;
  private logger;
  private validator;

  constructor(
    repository = new AmazonAdRepository(),
    priceService = new AmazonAdPriceService(),
    missingService = new AmazonAdMissingService(),
    activityCountService = new ActivityCountService(),
    anomalyManager = new AnomalyManager<AmazonAdSelectDto>([
      new CountryOutlierManager(new AmazonCountryOutlierReporter()),
      new PriceDropManager(new AmazonPriceDropReporter()),
    ]),
    anomalyCheckQueue = new AnomalyCheckQueue(anomalyManager),
    priceMapper = new AmazonAdListingPriceMapper(),
    idempotencyCache = IdempotencyCache.getInstance(),
    logger = SystemLogService.getInstance(),
    validator = new AmazonAdBatchValidator()
  ) {
    this.repository = repository;
    this.priceService = priceService;
    this.missingService = missingService;
    this.activityCountService = activityCountService;
    this.anomalyCheckQueue = anomalyCheckQueue;
    this.priceMapper = priceMapper;
    this.idempotencyCache = idempotencyCache;
    this.logger = logger;
    this.validator = validator;
  }

  async applyBatch(body: unknown, key?: string) {
    const startedAt = Date.now();
    const { batch, skipped } = this.validator.validate(body);
    const { prices, deleted } = batch;
    if (skipped.length) {
      this.logger.warn(LOG_SOURCE, `Skipped ${skipped.length} invalid results of a batch`, { skipped, key });
    }

    if (prices.length) {
      await this.idempotencyCache.run(key, () => this.storeBatchPrices(prices));
    }

    const deletedCount = deleted.length ? await this.repository.deleteMany(deleted) : 0;
    this.activityCountService.incrementBy("ad_deleted", "amazon", deletedCount);

    this.warnIfSlow({ prices, deleted }, Date.now() - startedAt, key);
    return { prices: prices.length, deleted: deletedCount };
  }

  waitForAnomalyChecks() {
    return this.anomalyCheckQueue.waitUntilIdle();
  }

  private warnIfSlow({ prices, deleted }: AmazonAdBatchDto, durationMs: number, key?: string) {
    if (durationMs <= SLOW_BATCH_MS) return;

    this.logger.warn(LOG_SOURCE, `Batch of ${prices.length} ads took ${durationMs} ms`, {
      ads: prices.length,
      prices: _.sumBy(prices, (item) => item.prices.length),
      deleted: deleted.length,
      durationMs,
      key,
      queuedAnomalyChecks: this.anomalyCheckQueue.size,
    });
  }

  private async storeBatchPrices(batch: AmazonAdBatchDto["prices"]) {
    const ads = _.keyBy(await this.repository.getByIds(batch.map((item) => item.id)), "id");
    const [found, missing] = _.partition(batch, (item) => ads[item.id]);
    if (missing.length) {
      this.logger.warn(
        LOG_SOURCE,
        `Skipped the prices of ${missing.length} ads missing in the database`,
        { adIds: missing.map((item) => item.id) }
      );
    }

    await this.priceService.store(found.flatMap(({ id, prices }) => prices.map((price) => ({ ...price, adId: id }))));
    await this.storeMissing(found);
    found.forEach((item) => this.handleScraped(ads[item.id], item.prices));
  }

  private async storeMissing(batch: AmazonAdBatchDto["prices"]) {
    const ads = batch.map((item) => ({ id: item.id, routeIds: item.missingRouteIds }));
    await this.missingService.store(ads).catch((error) => {
      this.logger.error(LOG_SOURCE, "Storing the missing routes of ads failed", {
        error,
        adIds: ads.filter((ad) => ad.routeIds.length).map((ad) => ad.id),
      });
    });
  }

  // Counts the scraped ad and queues its anomaly check
  private handleScraped(ad: AmazonAdSelectDto, prices: AmazonAdBatchPriceDto[]) {
    const scrapedCountryIds = prices.map((price) => price.countryId);
    this.activityCountService.increment("ad_scraped", "amazon", scrapedCountryIds);

    const getPrices = async () => {
      const countryPrices = await this.priceService.getComparisonByAd(ad.id);
      return this.priceMapper.toListingPrices(ad.asin, countryPrices, scrapedCountryIds);
    };
    this.anomalyCheckQueue.add(ad, getPrices, { adId: ad.id, asin: ad.asin, scrapedCountryIds });
  }
}
