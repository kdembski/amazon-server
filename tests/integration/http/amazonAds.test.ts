import { describe, expect, it, vi } from "vitest";
import { MessageFlags } from "discord.js";
import request from "supertest";
import { buildPriceDto } from "@tests/support/factories";
import { day, hoursAgo } from "@tests/support/dates";
import { createTestApp } from "@tests/support/integration/app";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import { prisma } from "@tests/support/integration/db";
import { messagesSentToToken } from "@tests/support/integration/discordInbox";
import {
  discordChannelToken,
  seedAd,
  seedAdMissing,
  seedCategory,
  seedAmazonCountry,
  seedAmazonCountryRoute,
  seedPrice,
} from "@tests/support/integration/seed";

const app = createTestApp();

describe("POST /amazon/ads/claim", () => {
  it("returns the next ads that are not excluded and stamps scrapedAt", async () => {
    const never = await seedAd({ excluded: false, scrapedAt: null });
    const older = await seedAd({ excluded: false, scrapedAt: day(1) });
    const newer = await seedAd({ excluded: false, scrapedAt: day(2) });
    const excluded = await seedAd({ excluded: true, scrapedAt: null });

    const res = await request(app).post("/amazon/ads/claim?batchSize=2").expect(200);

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

  it("returns [] when every ad is excluded", async () => {
    await seedAd({ excluded: true });

    const res = await request(app).post("/amazon/ads/claim").expect(200);

    expect(res.body).toEqual([]);
  });

  it("returns the routes an ad is missing in as skipRouteIds", async () => {
    const ad = await seedAd({ excluded: false });
    const missing = await seedAdMissing({ adId: ad.id });

    const res = await request(app).post("/amazon/ads/claim").expect(200);

    expect(res.body).toEqual([
      { id: ad.id, asin: ad.asin, name: ad.name, skipRouteIds: [missing.routeId] },
    ]);
  });

  it("rejects a negative batchSize with 400", async () => {
    await request(app).post("/amazon/ads/claim?batchSize=-5").expect(400);
  });
});

describe("POST /amazon/ads/batch anomalies", () => {
  it("stores prices, counts ad_scraped and posts a price drop message to Discord", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ adId: ad.id, countryId, value: 100, createdAt: hoursAgo(1) });

    await request(app)
      .post("/amazon/ads/batch")
      .send({ prices: [{ id: ad.id, prices: [{ countryId, value: 40, shippedByAmazon: true }] }], deleted: [] })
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
            prices: [buildPriceDto(scraped.id, countryId, 40)],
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
          prices: [buildPriceDto(scraped.id, countryId, 40)],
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

  it("skips invalid results, applies the rest and rejects a body without lists with 400", async () => {
    const ad = await seedAd();
    const { countryId } = await seedAmazonCountry();

    const res = await request(app)
      .post("/amazon/ads/batch")
      .send({ prices: [{ id: ad.id, prices: [{ countryId, value: 40 }, { countryId }] }, { id: "x" }], deleted: ["y"] })
      .expect(200);
    await request(app).post("/amazon/ads/batch").send({}).expect(400);

    expect(res.body).toEqual({ prices: 1, deleted: 0 });
    expect(await prisma.amazonAdPrice.count({ where: { adId: ad.id } })).toBe(1);
  });

  it("accepts a body over 100 kB", async () => {
    const countries = await Promise.all(Array.from({ length: 6 }, () => seedAmazonCountry()));
    const ads = await Promise.all(Array.from({ length: 300 }, () => seedAd()));
    const prices = ads.map((ad) => ({
      id: ad.id,
      prices: countries.map(({ countryId }) => buildPriceDto(ad.id, countryId, 40)),
    }));
    expect(JSON.stringify({ prices, deleted: [] }).length).toBeGreaterThan(100 * 1024);

    const res = await request(app).post("/amazon/ads/batch").send({ prices, deleted: [] });

    expect(res.status).toBe(200);
    expect(await prisma.amazonAdPrice.count()).toBe(1800);
  });
});

describe("CRUD /amazon/ads", () => {
  it("GET /:id returns one ad with its category", async () => {
    const category = await seedCategory({ name: "audio", active: true });
    const ad = await seedAd({ categoryId: category.id });

    const one = await request(app).get(`/amazon/ads/${ad.id}`).expect(200);

    expect(one.body).toMatchObject({
      id: ad.id,
      asin: ad.asin,
      category: { id: category.id, name: "audio", active: true },
    });
  });

  it("does not list, update or price ads outside a batch", async () => {
    const ad = await seedAd();

    await request(app).get("/amazon/ads").expect(404);
    await request(app).put(`/amazon/ads/${ad.id}`).send({ prices: [] }).expect(404);
    await request(app).post("/amazon/ads/prices").send({}).expect(404);
  });

  it("rejects an id that only starts with a number with 400 and deletes nothing", async () => {
    const ad = await seedAd();

    await request(app).delete(`/amazon/ads/${ad.id}abc`).expect(400);

    expect(await prisma.amazonAd.count()).toBe(1);
  });

  it("GET /:id answers 404 with the Prisma code for a missing ad", async () => {
    const res = await request(app).get("/amazon/ads/999").expect(404);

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
    await request(app).post("/amazon/ads").send({ asin: "B0HTTP0009" }).expect(400);
  });

  it("POST / with many ads skips duplicate asins and invalid ads and creates the rest", async () => {
    const body = { asin: "B0HTTP0001", name: "Ad", image: "img", categoryName: "audio" };
    await request(app).post("/amazon/ads").send(body).expect(200);

    const res = await request(app)
      .post("/amazon/ads")
      .send([body, { ...body, asin: "B0HTTP0002" }, { asin: "B0HTTP0003" }])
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
