import { describe, expect, it } from "vitest";
import request from "supertest";
import { FIXED_DATE } from "@tests/support/factories";
import { createTestApp } from "@tests/support/integration/app";
import { prisma } from "@tests/support/integration/db";
import { seedAd, seedCategory } from "@tests/support/integration/seed";

const app = createTestApp();

describe("/amazon/ads/categories", () => {
  it("GET / lists categories and POST /claim hands out the next one and stamps it", async () => {
    const scraped = await seedCategory({ scrapedAt: FIXED_DATE });
    const fresh = await seedCategory({ scrapedAt: null });

    const list = await request(app).get("/amazon/ads/categories").expect(200);
    const scrap = await request(app).post("/amazon/ads/categories/claim").expect(200);

    expect(list.body.map((c: { id: number }) => c.id).sort((a: number, b: number) => a - b)).toEqual(
      [scraped.id, fresh.id].sort((a, b) => a - b)
    );
    expect(scrap.body.id).toBe(fresh.id);
    const row = await prisma.amazonAdCategory.findUniqueOrThrow({ where: { id: fresh.id } });
    expect(row.scrapedAt).not.toBeNull();
  });

  it("POST /claim skips inactive categories and fails with 404 when none is active", async () => {
    const inactive = await seedCategory({ active: false, scrapedAt: null });
    const active = await seedCategory({ scrapedAt: FIXED_DATE });

    const scrap = await request(app).post("/amazon/ads/categories/claim").expect(200);
    expect(scrap.body.id).toBe(active.id);

    await prisma.amazonAdCategory.update({ where: { id: active.id }, data: { active: false } });
    await request(app).post("/amazon/ads/categories/claim").expect(404);
    const row = await prisma.amazonAdCategory.findUniqueOrThrow({ where: { id: inactive.id } });
    expect(row.scrapedAt).toBeNull();
  });

  it("POST / creates (inactive by default) and rejects a duplicate name with 422", async () => {
    const created = await request(app)
      .post("/amazon/ads/categories")
      .send({ name: "audio" })
      .expect(200);
    const dup = await request(app)
      .post("/amazon/ads/categories")
      .send({ name: "audio" })
      .expect(422);

    expect(created.body).toMatchObject({ name: "audio", active: false, scrapedAt: null });
    expect(dup.text).toMatch(/^Unique constraint failed on the/);
  });

  it("PUT /:id activates a category and keeps its name", async () => {
    const { id } = await seedCategory({ name: "audio", active: false });

    const res = await request(app).put(`/amazon/ads/categories/${id}`).send({ active: true }).expect(200);
    await request(app).put(`/amazon/ads/categories/${id}`).send({ active: 1 }).expect(400);
    await request(app).put("/amazon/ads/categories/999999").send({ active: true }).expect(404);

    expect(res.body).toMatchObject({ name: "audio", active: true });
  });

  it("PUT /:id renames and DELETE /:id removes the category with its ads", async () => {
    const category = await seedCategory({ name: "audio" });
    await seedAd({ categoryId: category.id });

    await request(app)
      .put(`/amazon/ads/categories/${category.id}`)
      .send({ name: "hifi" })
      .expect(200);
    const renamed = await prisma.amazonAdCategory.findUniqueOrThrow({ where: { id: category.id } });

    await request(app).delete(`/amazon/ads/categories/${category.id}`).expect(200);

    expect(renamed.name).toBe("hifi");
    expect(await prisma.amazonAdCategory.count()).toBe(0);
    expect(await prisma.amazonAd.count()).toBe(0);
  });
});
