import { describe, expect, it } from "vitest";
import request from "supertest";
import { createTestApp } from "@tests/support/integration/app";
import { prisma } from "@tests/support/integration/db";
import { seedCountry, seedCurrency } from "@tests/support/integration/seed";

const app = createTestApp();

describe("/countries", () => {
  it("POST / creates a country for a currency, GET / lists it, PUT /:id and DELETE /:id work", async () => {
    const pln = await seedCurrency({ code: "PLN" });
    const eur = await seedCurrency({ code: "EUR" });

    const created = await request(app)
      .post("/countries")
      .send({ name: "Poland", code: "pl", currencyId: pln.id })
      .expect(200);
    expect(created.body).toMatchObject({ name: "Poland", code: "pl", currencyId: pln.id });

    const list = await request(app).get("/countries").expect(200);
    expect(list.body.map((c: { id: number }) => c.id)).toEqual([created.body.id]);

    await request(app)
      .put(`/countries/${created.body.id}`)
      .send({ name: "Polska", code: "pl", currencyId: eur.id })
      .expect(200);
    const updated = await prisma.country.findUniqueOrThrow({ where: { id: created.body.id } });
    expect([updated.name, updated.currencyId]).toEqual(["Polska", eur.id]);

    await request(app).delete(`/countries/${created.body.id}`).expect(200);
    expect(await prisma.country.count()).toBe(0);
  });

  it("answers 422 for an unknown currency, 400 for missing fields and 404 for an unknown country", async () => {
    const { id } = await seedCountry();

    await request(app).post("/countries").send({ name: "Poland", code: "xx", currencyId: 999 }).expect(422);
    await request(app).put(`/countries/${id}`).send({ currencyId: 999 }).expect(422);
    await request(app).post("/countries").send({ name: "Poland" }).expect(400);
    await request(app).put("/countries/999999").send({ name: "Poland" }).expect(404);
  });

  it("POST / rejects a duplicate code with 422", async () => {
    const country = await seedCountry({ code: "pl" });

    const res = await request(app)
      .post("/countries")
      .send({ name: "Poland", code: "pl", currencyId: country.currencyId })
      .expect(422);

    expect(res.text).toMatch(/^Unique constraint failed on the/);
  });
});
