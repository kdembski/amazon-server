import { describe, expect, it, vi } from "vitest";
import { AmazonAdScrapeResultService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapeResultService";
import { AnomalyManager } from "@/modules/anomalies/shared/AnomalyManager";
import { CountryOutlierManager } from "@/modules/anomalies/country-outlier/CountryOutlierManager";
import { PriceDropManager } from "@/modules/anomalies/price-drop/PriceDropManager";
import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonCountryOutlierReporter } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierReporter";
import { AmazonPriceDropReporter } from "@/modules/marketplaces/amazon/services/AmazonPriceDropReporter";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import {
  fakeAmazonCountryOutlierDiscordService,
  fakeAmazonPriceDropDiscordService,
} from "../../../../../support/fakes";
import { prisma } from "../../../../../support/integration/db";
import {
  seedAd,
  seedAmazonCountry,
  seedMarket,
  seedPrice,
} from "../../../../../support/integration/seed";

// Real repositories and services (constructor defaults), only the Discord
// senders are faked. `undefined` positional arguments keep the defaults.
const buildResultService = () => {
  const priceDrop = fakeAmazonPriceDropDiscordService();
  const countryOutlier = fakeAmazonCountryOutlierDiscordService();
  const service = new AmazonAdScrapeResultService(
    undefined,
    undefined,
    undefined,
    undefined,
    new AnomalyManager<AmazonAdSelectDto>([
      new CountryOutlierManager(
        new AmazonCountryOutlierReporter(undefined, countryOutlier.service)
      ),
      new PriceDropManager(
        new AmazonPriceDropReporter(undefined, priceDrop.service)
      ),
    ])
  );
  return { service, priceDrop, countryOutlier };
};

describe("AmazonAdScrapeResultService (MySQL)", () => {
  describe("updatePrices", () => {
    it("stores prices, counts ad_scraped and reports a halved price as a price drop", async () => {
      const { service, priceDrop } = buildResultService();
      const ad = await seedAd();
      const { countryId } = await seedAmazonCountry();
      await seedPrice({ adId: ad.id, countryId, value: 100, createdAt: new Date(Date.now() - 3_600_000) });

      await service.updatePrices(ad.id, [
        { adId: ad.id, countryId, value: 40, shippedByAmazon: true },
      ]);

      expect(await prisma.amazonAdPrice.count({ where: { adId: ad.id } })).toBe(2);
      expect(ActivityCounter.getInstance().counts.get("ad_scraped:amazon")?.count).toBe(1);
      // The anomaly managers run after updatePrices resolves.
      await vi.waitFor(() => expect(priceDrop.send).toHaveBeenCalledTimes(1));
      const priceDrops = await prisma.businessLog.findMany({
        where: { type: "price_drop_sent" },
      });
      expect(priceDrops).toHaveLength(1);
      expect(priceDrops[0].data).toMatchObject({ asin: ad.asin });
      const [sentListing, sentGroups] = priceDrop.send.mock.calls[0] as [
        AmazonAdSelectDto,
        ListingPrice[][]
      ];
      expect(sentListing.asin).toBe(ad.asin);
      expect(sentGroups.map((g) => g.map((p) => p.value.toNumber()))).toEqual([[40, 100]]);
    });

    it("keeps an unchanged price in one row and reports its drop only once", async () => {
      const { service, priceDrop } = buildResultService();
      const ad = await seedAd();
      const { countryId } = await seedAmazonCountry();
      await seedPrice({ adId: ad.id, countryId, value: 100, createdAt: new Date(Date.now() - 3_600_000) });
      const price = { adId: ad.id, countryId, value: 40, shippedByAmazon: true };

      await service.updatePrices(ad.id, [price]);
      await vi.waitFor(() => expect(priceDrop.send).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve, 20));
      await service.updatePrices(ad.id, [price]);
      await new Promise((resolve) => setTimeout(resolve, 200));

      const prices = await prisma.amazonAdPrice.findMany({ where: { adId: ad.id }, orderBy: { createdAt: "asc" } });
      expect(prices.map((p) => p.value.toNumber())).toEqual([100, 40]);
      expect(prices[1].lastSeenAt!.getTime()).toBeGreaterThan(prices[1].createdAt.getTime());
      expect(priceDrop.send).toHaveBeenCalledTimes(1);
    });

    it("stores the valid prices and counts ad_scraped when one price of the batch is invalid", async () => {
      const { service } = buildResultService();
      const ad = await seedAd();
      const { countryId } = await seedAmazonCountry();

      await service.updatePrices(ad.id, [
        { adId: ad.id, countryId, value: 40, shippedByAmazon: true },
        { adId: ad.id, countryId: 999, value: 50, shippedByAmazon: true },
      ]);

      const prices = await prisma.amazonAdPrice.findMany({ where: { adId: ad.id } });
      expect(prices.map((p) => [p.countryId, p.value.toNumber()])).toEqual([[countryId, 40]]);
      expect(ActivityCounter.getInstance().counts.get("ad_scraped:amazon")?.count).toBe(1);
      await vi.waitFor(async () =>
        expect(
          await prisma.systemLog.count({
            where: { message: "Batch insert of 2 prices failed, 1 of them were not stored one by one" },
          })
        ).toBe(1)
      );
    });

    it("reports a country outlier when the cheapest market is under 10 % of the next one", async () => {
      const { service, countryOutlier, priceDrop } = buildResultService();
      const ad = await seedAd();
      const pl = await seedMarket({ countryCode: "pl", currencyCode: "PLN" });
      const de = await seedMarket({ countryCode: "de", currencyCode: "EUR", rateToPln: 4.3 });
      const se = await seedMarket({ countryCode: "se", currencyCode: "SEK", rateToPln: 0.4 });
      const gb = await seedMarket({ countryCode: "gb", currencyCode: "GBP", rateToPln: 5 });

      await service.updatePrices(ad.id, [
        { adId: ad.id, countryId: pl.country.id, value: 1000, shippedByAmazon: true },
        { adId: ad.id, countryId: de.country.id, value: 300, shippedByAmazon: true },
        { adId: ad.id, countryId: se.country.id, value: 100, shippedByAmazon: true },
        { adId: ad.id, countryId: gb.country.id, value: 400, shippedByAmazon: true },
      ]);

      // 40 PLN (se) vs the median 1290 PLN (de): channel 3 (90 %) and channel 4 (0-50 PLN).
      await vi.waitFor(() => expect(countryOutlier.send).toHaveBeenCalledTimes(2));
      expect(countryOutlier.send.mock.calls.map((c) => c[2]).sort()).toEqual([3, 4]);
      const events = await prisma.businessLog.findMany({
        where: { type: "country_outlier_sent" },
      });
      const channels = events.map((e) => (e.data as { channel: string }).channel);
      expect(channels.sort()).toEqual(["3", "4"]);
      expect(events[0].data).toMatchObject({
        asin: ad.asin,
        prices: [
          { country: "se", value: "40" },
          { country: "pl", value: "1000" },
          { country: "de", value: "1290" },
          { country: "gb", value: "2000" },
        ],
      });
      const [, sentPrices] = countryOutlier.send.mock.calls[0] as [
        AmazonAdSelectDto,
        ListingPrice[]
      ];
      expect(sentPrices.map((p) => [p.country.code, p.value.toNumber()])).toEqual([
        ["se", 40],
        ["pl", 1000],
        ["de", 1290],
        ["gb", 2000],
      ]);
      expect(priceDrop.send).not.toHaveBeenCalled();
    });

    it("reports an outlier once while only the other countries change", async () => {
      const { service, countryOutlier } = buildResultService();
      const ad = await seedAd();
      const pl = await seedMarket({ countryCode: "pl", currencyCode: "PLN" });
      const de = await seedMarket({ countryCode: "de", currencyCode: "EUR", rateToPln: 4.3 });
      const se = await seedMarket({ countryCode: "se", currencyCode: "SEK", rateToPln: 0.4 });
      const gb = await seedMarket({ countryCode: "gb", currencyCode: "GBP", rateToPln: 5 });
      const price = (market: typeof pl, value: number) => {
        return { adId: ad.id, countryId: market.country.id, value, shippedByAmazon: true };
      };
      const reported = () => prisma.amazonCountryOutlierReport.findMany();

      // Two countries: no check. The third country makes 20 PLN (pl) an outlier at an unchanged price.
      await service.updatePrices(ad.id, [price(pl, 20), price(de, 30)]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await service.updatePrices(ad.id, [price(pl, 20), price(de, 30), price(se, 300)]);
      await vi.waitFor(async () => expect(await reported()).toHaveLength(1));
      await service.updatePrices(ad.id, [price(pl, 20), price(de, 35), price(se, 300), price(gb, 60)]);
      await new Promise((resolve) => setTimeout(resolve, 300));

      // 20 PLN vs the median 120 PLN: channels 2 and 4, sent once each.
      expect(countryOutlier.send.mock.calls.map((c) => c[2]).sort()).toEqual([2, 4]);
      expect((await reported())[0]).toMatchObject({ adId: ad.id, countryId: pl.country.id });
      expect((await reported())[0].value.toNumber()).toBe(20);
    });

    it("ignores recent prices of countries missing from the scrape", async () => {
      const { service, countryOutlier } = buildResultService();
      const ad = await seedAd();
      const pl = await seedMarket({ countryCode: "pl", currencyCode: "PLN" });
      const de = await seedMarket({ countryCode: "de", currencyCode: "EUR", rateToPln: 4.3 });
      const fr = await seedMarket({ countryCode: "fr", currencyCode: "NOK", rateToPln: 0.4 });
      const italy = await seedMarket({ countryCode: "it", currencyCode: "DKK", rateToPln: 0.6 });
      const se = await seedMarket({ countryCode: "se", currencyCode: "SEK", rateToPln: 0.4 });
      const ch = await seedMarket({ countryCode: "ch", currencyCode: "CHF", rateToPln: 4.3 });
      for (const [country, value] of [[de, 10], [fr, 125], [italy, 100]] as const) {
        await seedPrice({ adId: ad.id, countryId: country.country.id, value, createdAt: new Date() });
      }

      // 40 PLN (se) is 96 % below the weighted median of pl and ch (1000 PLN); de, fr and it
      // (43, 50 and 60 PLN) would bring it under 50 % if they were compared.
      await service.updatePrices(ad.id, [
        { adId: ad.id, countryId: pl.country.id, value: 1000, shippedByAmazon: true },
        { adId: ad.id, countryId: se.country.id, value: 100, shippedByAmazon: true },
        { adId: ad.id, countryId: ch.country.id, value: 300, shippedByAmazon: true },
      ]);

      await vi.waitFor(() => expect(countryOutlier.send).toHaveBeenCalledTimes(2));
      const [, sentPrices] = countryOutlier.send.mock.calls[0] as [AmazonAdSelectDto, ListingPrice[]];
      expect(sentPrices.map((p) => p.country.code)).toEqual(["se", "pl", "ch"]);
    });

    it("reports a price drop in the market currency while the country outlier check runs", async () => {
      const { service, priceDrop } = buildResultService();
      const ad = await seedAd();
      const pl = await seedMarket({ countryCode: "pl", currencyCode: "PLN" });
      const de = await seedMarket({ countryCode: "de", currencyCode: "EUR", rateToPln: 4.3 });
      const se = await seedMarket({ countryCode: "se", currencyCode: "SEK", rateToPln: 0.4 });
      await seedPrice({ adId: ad.id, countryId: de.country.id, value: 100, createdAt: new Date(Date.now() - 3_600_000) });

      await service.updatePrices(ad.id, [
        { adId: ad.id, countryId: pl.country.id, value: 500, shippedByAmazon: true },
        { adId: ad.id, countryId: de.country.id, value: 40, shippedByAmazon: true },
        { adId: ad.id, countryId: se.country.id, value: 1000, shippedByAmazon: true },
      ]);

      await vi.waitFor(() => expect(priceDrop.send).toHaveBeenCalledTimes(1));
      const [, sentGroups] = priceDrop.send.mock.calls[0] as [
        AmazonAdSelectDto,
        ListingPrice[][]
      ];
      expect(sentGroups.map((g) => g.map((p) => p.value.toNumber()))).toEqual([[40, 100]]);
    });
  });

  describe("applyBatch", () => {
    it("stores the prices of every ad and counts ad_scraped per ad", async () => {
      const { service } = buildResultService();
      const first = await seedAd();
      const second = await seedAd();
      const de = await seedAmazonCountry();
      const fr = await seedAmazonCountry();

      const result = await service.applyBatch({
        prices: [first, second].map((ad) => ({
          id: ad.id,
          prices: [de, fr].map(({ countryId }) => ({
            adId: ad.id,
            countryId,
            value: 40,
            shippedByAmazon: true,
          })),
        })),
        deleted: [],
      });

      expect(result).toEqual({ prices: 2, deleted: 0 });
      expect(await prisma.amazonAdPrice.count({ where: { adId: first.id } })).toBe(2);
      expect(await prisma.amazonAdPrice.count({ where: { adId: second.id } })).toBe(2);
      expect(ActivityCounter.getInstance().counts.get("ad_scraped:amazon")?.count).toBe(2);
    });

    it("stores the valid prices of every ad when one price is invalid", async () => {
      const { service } = buildResultService();
      const broken = await seedAd();
      const valid = await seedAd();
      const { countryId } = await seedAmazonCountry();

      await service.applyBatch({
        prices: [
          {
            id: broken.id,
            prices: [
              { adId: broken.id, countryId, value: 40, shippedByAmazon: true },
              { adId: broken.id, countryId: 999, value: 50, shippedByAmazon: true },
            ],
          },
          {
            id: valid.id,
            prices: [{ adId: valid.id, countryId, value: 30, shippedByAmazon: true }],
          },
        ],
        deleted: [],
      });

      const prices = await prisma.amazonAdPrice.findMany({ orderBy: { adId: "asc" } });
      expect(prices.map((p) => [p.adId, p.value.toNumber()])).toEqual([
        [broken.id, 40],
        [valid.id, 30],
      ]);
    });

    it("deletes ads with their prices and ignores missing ids", async () => {
      const { service } = buildResultService();
      const gone = await seedAd();
      const kept = await seedAd();
      await seedPrice({ adId: gone.id });

      const result = await service.applyBatch({ prices: [], deleted: [gone.id, 999999] });

      expect(result).toEqual({ prices: 0, deleted: 1 });
      expect(await prisma.amazonAd.findMany({ select: { id: true } })).toEqual([{ id: kept.id }]);
      expect(await prisma.amazonAdPrice.count()).toBe(0);
    });

    it("accepts empty lists", async () => {
      const { service } = buildResultService();

      expect(await service.applyBatch({ prices: [], deleted: [] })).toEqual({
        prices: 0,
        deleted: 0,
      });
    });

    it("runs the anomaly check per ad", async () => {
      const { service, priceDrop } = buildResultService();
      const dropped = await seedAd();
      const steady = await seedAd();
      const { countryId } = await seedAmazonCountry();
      const hourAgo = new Date(Date.now() - 3_600_000);
      await seedPrice({ adId: dropped.id, countryId, value: 100, createdAt: hourAgo });
      await seedPrice({ adId: steady.id, countryId, value: 100, createdAt: hourAgo });

      await service.applyBatch({
        prices: [
          { id: dropped.id, prices: [{ adId: dropped.id, countryId, value: 40, shippedByAmazon: true }] },
          { id: steady.id, prices: [{ adId: steady.id, countryId, value: 100, shippedByAmazon: true }] },
        ],
        deleted: [],
      });

      await vi.waitFor(() => expect(priceDrop.send).toHaveBeenCalledTimes(1));
      expect((priceDrop.send.mock.calls[0][0] as AmazonAdSelectDto).asin).toBe(dropped.asin);
    });
  });
});
