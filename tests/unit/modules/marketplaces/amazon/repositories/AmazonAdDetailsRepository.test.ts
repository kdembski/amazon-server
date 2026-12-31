import { describe, expect, it } from "vitest";
import { AmazonAdDetailsRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdDetailsRepository";
import { FIXED_DATE } from "@tests/support/factories";
import { fakePrisma } from "@tests/support/fakes";

describe("AmazonAdDetailsRepository", () => {
  it("set upserts the details and keeps createdAt", async () => {
    const db = fakePrisma();
    const repository = new AmazonAdDetailsRepository(db.prisma);
    const update = { brand: "Bosch", model: null, used: false, other: "", updatedAt: FIXED_DATE };
    const data = { ...update, adId: 7, createdAt: FIXED_DATE };

    await repository.set(data);

    expect(db.amazonAdDetails.upsert).toHaveBeenCalledWith({ where: { adId: 7 }, create: data, update });
  });
});
