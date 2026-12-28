import { addDays } from "date-fns";
import { describe, expect, it } from "vitest";
import { AmazonAdDetailsRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdDetailsRepository";
import { FIXED_DATE } from "@tests/support/factories";
import { prisma } from "@tests/support/integration/db";
import { seedAd } from "@tests/support/integration/seed";

const repository = new AmazonAdDetailsRepository(prisma);
const nextDay = addDays(FIXED_DATE, 1);

const buildDetails = (adId: number) => ({
  adId,
  brand: "Bosch",
  model: "GSR",
  used: false,
  other: "",
  createdAt: FIXED_DATE,
  updatedAt: FIXED_DATE,
});

describe("AmazonAdDetailsRepository (MySQL)", () => {
  it("stores the details and replaces them on the next set", async () => {
    const { id } = await seedAd();

    await repository.set(buildDetails(id));
    await repository.set({ ...buildDetails(id), brand: null, model: "GSB", createdAt: nextDay, updatedAt: nextDay });

    const rows = await prisma.amazonAdDetails.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      adId: id,
      brand: null,
      model: "GSB",
      createdAt: FIXED_DATE,
      updatedAt: nextDay,
    });
  });

  it("deletes the details with their ad", async () => {
    const { id } = await seedAd();
    await repository.set(buildDetails(id));

    await prisma.amazonAd.delete({ where: { id } });

    expect(await prisma.amazonAdDetails.count()).toBe(0);
  });

  it("rejects details of a deleted ad", async () => {
    await expect(repository.set(buildDetails(999))).rejects.toThrow();
  });
});
