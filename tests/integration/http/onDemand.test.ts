import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { createTestApp } from "@tests/support/integration/app";

const app = createTestApp();

const queue = () => OnDemandQueue.getInstance();
const offers = [{ name: "Transcend SDXC 128GB", price: 313.22 }];

const detailsOutput = {
  brand: "Logitech",
  model: null,
  quantity: null,
  used: false,
  color: null,
  size: null,
  weight: null,
  capacity: null,
  gtin: null,
  other: "Kolor: czarny",
};

describe("on-demand endpoints", () => {
  beforeEach(() => {
    for (const [site, type] of [["amazon", "details"], ["ceneo", "search"], ["skapiec", "search"], ["allegro", "search"]] as const) {
      queue().getForScraping(site, type, 1000);
    }
  });

  it("POST /ceneo/search/claim hands out a queued request and POST /ceneo/search/batch resolves it", async () => {
    const pending = queue().request("ceneo", "search", { queries: ["Transcend SDC500S"] });

    const scrap = await request(app).post("/ceneo/search/claim").query({ batchSize: 5 }).expect(200);
    expect(scrap.body).toEqual([
      { id: expect.any(String), input: { queries: ["Transcend SDC500S"] }, timeoutMs: expect.any(Number) },
    ]);

    const batch = await request(app)
      .post("/ceneo/search/batch")
      .send({ results: [{ id: scrap.body[0].id, status: "ok", output: { offers } }] })
      .expect(200);

    expect(batch.body).toEqual({ applied: 1 });
    await expect(pending).resolves.toEqual({ offers });
  });

  it("POST /amazon/details/batch resolves a bad output with null and applies the rest", async () => {
    const bad = queue().request("amazon", "details", { asin: "B0X1", tld: "pl" });
    const good = queue().request("amazon", "details", { asin: "B0X2", tld: "pl" });
    const scrap = await request(app).post("/amazon/details/claim").expect(200);
    const [first, second] = scrap.body;

    await request(app)
      .post("/amazon/details/batch")
      .send({
        results: [
          { id: first.id, status: "ok", output: { details: 1 } },
          { id: second.id, status: "ok", output: detailsOutput },
        ],
      })
      .expect(200);

    await expect(bad).resolves.toBeNull();
    await expect(good).resolves.toEqual(detailsOutput);
  });

  it("POST /allegro/search/claim answers an empty batch", async () => {
    const scrap = await request(app).post("/allegro/search/claim").query({ batchSize: 1 }).expect(200);

    expect(scrap.body).toEqual([]);
  });

  it("POST /skapiec/search/batch answers 400 for a body without results", async () => {
    await request(app).post("/skapiec/search/batch").send({}).expect(400);
  });
});
