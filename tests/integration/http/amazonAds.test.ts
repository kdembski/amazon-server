import { beforeAll, describe, expect, it, vi } from "vitest";
import { MessageFlags } from "discord.js";
import request from "supertest";
import type { Express } from "express";
import { FIXED_DATE } from "../../support/factories";
import { createTestApp } from "../../support/integration/app";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import { prisma } from "../../support/integration/db";
import { messagesSentToToken } from "../../support/integration/discordInbox";
import {
  discordChannelToken,
  seedAd,
  seedAdMissing,
  seedCategory,
  seedAmazonCountry,
  seedAmazonCountryRoute,
  seedPrice,
} from "../../support/integration/seed";

const day = (n: number) => new Date(FIXED_DATE.getTime() + n * 86_400_000);

let app: Express;
beforeAll(() => {
  app = createTestApp();
});

describe("GET /amazon/ads/scrap", () => {
  it("returns the next ads that are not excluded and stamps scrapedAt", async () => {
    const never = await seedAd({ excluded: false, scrapedAt: null });
    const older = await seedAd({ excluded: false, scrapedAt: day(1) });
    const newer = await seedAd({ excluded: false, scrapedAt: day(2) });
    const excluded = await seedAd({ excluded: true, scrapedAt: null });

    const res = await request(app).get("/amazon/ads/scrap?batchSize=2").expect(200);

    expect(res.body).toEqual([
      { id: never.id, asin: never.asin, name: never.name, skipRouteIds: [] },
      { id: older.id, asin: older.asin, name: older.name, skipRouteIds: [] },
    ]);
    const rows = await prisma.amazonAd.findMany({ orderBy: { id: "asc" } });
    expect(rows.map((r) => r.id)).toEqual([never.id, older.id, newer.id, excluded.id]);
    expect(rows.slice(0, 3).map((r) => r.scrapedAt!.getTime() > day(2).getTime())).toEqual([
      true,
      true,
      false,
    ]);
    expect(rows[3].scrapedAt).toBeNull();
  });

  it("is not shadowed by GET /:id and returns [] when every ad is excluded", async () => {
    await seedAd({ excluded: true });

    const res = await request(app).get("/amazon/ads/scrap").expect(200);

    expect(res.body).toEqual([]);
  });

  it("returns the routes an ad is missing in as skipRouteIds", async () => {
    const ad = await seedAd({ excluded: false });
    const missing = await seedAdMissing({ adId: ad.id });

    const res = await request(app).get("/amazon/ads/scrap").expect(200);

    expect(res.body).toEqual([
      { id: ad.id, asin: ad.asin, name: ad.name, skipRouteIds: [missing.routeId] },
    ]);
  });
});

describe("PUT /amazon/ads/:id", () => {
  it("stores prices, counts ad_scraped and posts a price drop message to Discord", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId, value: 100, createdAt: new Date(Date.now() - 3_600_000) });

    await request(app)
      .put(`/amazon/ads/${ad.id}`)
      .send({ prices: [{ adId: ad.id, countryId, value: 40, shippedByAmazon: true }] })
      .expect(200);

    expect(await prisma.amazonAdPrice.count({ where: { adId: ad.id } })).toBe(2);
    expect(ActivityCounter.getInstance().counts.get("ad_scraped:amazon")?.count).toBe(1);
    await vi.waitFor(() =>
      expect(messagesSentToToken(discordChannelToken(7))).toHaveLength(1)
    );
    expect(await prisma.businessLog.count({ where: { type: "price_drop_sent" } })).toBe(1);
    const { options } = messagesSentToToken(discordChannelToken(7))[0];
    expect(options).toMatchObject({ flags: MessageFlags.IsComponentsV2, withComponents: true });
    expect(JSON.stringify(options)).toContain(JSON.stringify(`### ${ad.name}\n-# ${ad.asin}`));
  });
});

describe("POST /amazon/ads/batch", () => {
  it("stores prices and deletes ads and is not shadowed by /:id", async () => {
    const scraped = await seedAd();
    const gone = await seedAd();
    const { countryId } = await seedAmazonCountry();

    const res = await request(app)
      .post("/amazon/ads/batch")
      .send({
        prices: [
          {
            id: scraped.id,
            prices: [{ adId: scraped.id, countryId, value: 40, shippedByAmazon: true }],
          },
        ],
        deleted: [gone.id],
      })
      .expect(200);

    expect(res.body).toEqual({ prices: 1, deleted: 1 });
    expect(await prisma.amazonAdPrice.count({ where: { adId: scraped.id } })).toBe(1);
    expect(await prisma.amazonAd.count({ where: { id: gone.id } })).toBe(0);
  });

  it("stores the routes an ad is missing in", async () => {
    const ad = await seedAd();
    const { id: routeId } = await seedAmazonCountryRoute();

    await request(app)
      .post("/amazon/ads/batch")
      .send({ prices: [{ id: ad.id, prices: [], missingRouteIds: [routeId] }], deleted: [] })
      .expect(200);

    const rows = await prisma.amazonAdMissing.findMany();
    expect(rows.map((row) => [row.adId, row.routeId])).toEqual([[ad.id, routeId]]);
  });

  it("stores the prices of a retried batch once and still deletes", async () => {
    const scraped = await seedAd();
    const { countryId } = await seedAmazonCountry();
    const body = {
      prices: [
        {
          id: scraped.id,
          prices: [{ adId: scraped.id, countryId, value: 40, shippedByAmazon: true }],
        },
      ],
      deleted: [],
    };
    const send = () =>
      request(app)
        .post("/amazon/ads/batch")
        .set("Idempotency-Key", `retry-${scraped.id}`)
        .send(body)
        .expect(200);

    await send();
    await send();

    expect(await prisma.amazonAdPrice.count({ where: { adId: scraped.id } })).toBe(1);
    expect(ActivityCounter.getInstance().counts.get("ad_scraped:amazon")?.count).toBe(1);
  });

  it("accepts a body over 100 kB", async () => {
    const countries = await Promise.all(Array.from({ length: 6 }, () => seedAmazonCountry()));
    const ads = await Promise.all(Array.from({ length: 300 }, () => seedAd()));
    const prices = ads.map((ad) => ({
      id: ad.id,
      prices: countries.map(({ countryId }) => ({
        adId: ad.id,
        countryId,
        value: 40,
        shippedByAmazon: true,
      })),
    }));
    expect(JSON.stringify({ prices, deleted: [] }).length).toBeGreaterThan(100 * 1024);

    const res = await request(app).post("/amazon/ads/batch").send({ prices, deleted: [] });

    expect(res.status).toBe(200);
    expect(await prisma.amazonAdPrice.count()).toBe(1800);
  });
});

describe("CRUD /amazon/ads", () => {
  it("GET / lists ads and GET /:id returns one with its category", async () => {
    const category = await seedCategory({ name: "audio", active: true });
    const ad = await seedAd({ categoryId: category.id });

    const list = await request(app).get("/amazon/ads").expect(200);
    const one = await request(app).get(`/amazon/ads/${ad.id}`).expect(200);

    expect(list.body.map((a: { id: number }) => a.id)).toEqual([ad.id]);
    expect(one.body).toMatchObject({
      id: ad.id,
      asin: ad.asin,
      category: { id: category.id, name: "audio", active: true },
    });
  });

  it("GET /:id answers 500 with the Prisma code for a missing ad", async () => {
    const res = await request(app).get("/amazon/ads/999").expect(500);

    expect(res.text).toContain("P2025");
  });

  it("POST / creates one ad or many and rejects a duplicate asin with 422", async () => {
    const body = { asin: "B0HTTP0001", name: "Ad", image: "img", categoryName: "audio" };

    const one = await request(app).post("/amazon/ads").send(body).expect(200);
    const many = await request(app)
      .post("/amazon/ads")
      .send([
        { ...body, asin: "B0HTTP0002" },
        { ...body, asin: "B0HTTP0003" },
      ])
      .expect(200);
    const dup = await request(app).post("/amazon/ads").send(body).expect(422);

    expect(one.body).toMatchObject({ asin: "B0HTTP0001", excluded: null });
    expect(many.body).toEqual({ count: 2 });
    expect(await prisma.amazonAdCategory.count()).toBe(1);
    expect(dup.text).toMatch(/^Unique constraint failed on the/);
  });

  it("POST / with many ads skips duplicate asins and creates the rest", async () => {
    const body = { asin: "B0HTTP0001", name: "Ad", image: "img", categoryName: "audio" };
    await request(app).post("/amazon/ads").send(body).expect(200);

    const res = await request(app)
      .post("/amazon/ads")
      .send([body, { ...body, asin: "B0HTTP0002" }])
      .expect(200);

    expect(res.body).toEqual({ count: 1 });
    expect(await prisma.amazonAd.count()).toBe(2);
  });

  it("DELETE /:id removes the ad", async () => {
    const ad = await seedAd();

    await request(app).delete(`/amazon/ads/${ad.id}`).expect(200);

    expect(await prisma.amazonAd.count()).toBe(0);
  });
});
