import { describe, expect, it } from "vitest";
import request from "supertest";
import { createTestApp } from "@tests/support/integration/app";
import { prisma } from "@tests/support/integration/db";
import { seedCurrency, seedPln, seedRate } from "@tests/support/integration/seed";

const app = createTestApp();

describe("/currencies/rates", () => {
  it("POST / creates a rate, GET / lists it, PUT /:id changes the value and DELETE /:id removes it", async () => {
    const pln = await seedPln();
    const eur = await seedCurrency({ code: "EUR" });

    const created = await request(app)
      .post("/currencies/rates")
      .send({ value: 4.3, sourceId: eur.id, targetId: pln.id })
      .expect(200);
    expect(created.body).toMatchObject({ sourceId: eur.id, targetId: pln.id, value: "4.3" });

    const list = await request(app).get("/currencies/rates").expect(200);
    expect(list.body).toMatchObject([{ id: created.body.id, value: "4.3", source: { code: "EUR" } }]);

    await request(app)
      .put(`/currencies/rates/${created.body.id}`)
      .send({ value: 4.5 })
      .expect(200);
    const updated = await prisma.currencyExchangeRate.findUniqueOrThrow({
      where: { id: created.body.id },
    });
    expect(updated.value.toString()).toBe("4.5");

    await request(app).delete(`/currencies/rates/${created.body.id}`).expect(200);
    expect(await prisma.currencyExchangeRate.count()).toBe(0);
  });

  it("POST / answers 422 for an unknown currency and 400 for an invalid value", async () => {
    await request(app).post("/currencies/rates").send({ value: 4.3, sourceId: 998, targetId: 999 }).expect(422);
    await request(app).post("/currencies/rates").send({ value: 0, sourceId: 998, targetId: 999 }).expect(400);
  });

  it("POST / rejects a duplicate source/target pair with 422", async () => {
    const pln = await seedPln();
    const eur = await seedCurrency({ code: "EUR" });
    await seedRate({ sourceId: eur.id, targetId: pln.id });

    const res = await request(app)
      .post("/currencies/rates")
      .send({ value: 4.3, sourceId: eur.id, targetId: pln.id })
      .expect(422);

    expect(res.text).toMatch(/^Unique constraint failed on the/);
  });
});
