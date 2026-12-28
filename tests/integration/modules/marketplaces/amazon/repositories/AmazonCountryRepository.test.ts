import { describe, expect, it } from "vitest";
import { AmazonCountryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonCountryRepository";
import { prisma } from "@tests/support/integration/db";
import {
  seedAmazonCountry,
  seedAmazonCountryRoute,
  seedCountry,
  seedPrice,
} from "@tests/support/integration/seed";

const repository = new AmazonCountryRepository(prisma);

describe("AmazonCountryRepository (MySQL)", () => {
  it("reads and updates by country id", async () => {
    const { countryId } = await seedAmazonCountry({ tld: "be", active: false });

    await repository.update(countryId, { tld: "com.be", active: true });

    expect(await prisma.amazonCountry.findUnique({ where: { countryId } })).toMatchObject({
      countryId,
      tld: "com.be",
      active: true,
    });
    expect(await repository.getAll()).toHaveLength(1);
  });

  it("getCountryCodes maps every Amazon TLD to the ISO code of its country", async () => {
    await seedAmazonCountry({ tld: "co.uk", countryId: (await seedCountry({ code: "gb" })).id });
    await seedAmazonCountry({ tld: "de", countryId: (await seedCountry({ code: "de" })).id });

    expect(await repository.getCountryCodes()).toEqual({ "co.uk": "gb", de: "de" });
  });

  it("getForScraping returns scraped countries only, with their routes highest priority first", async () => {
    const scraped = await seedAmazonCountry({ tld: "de", scraped: true, active: true });
    const low = await seedAmazonCountryRoute({ countryId: scraped.countryId, priority: 1, pdpSource: "twister" });
    const high = await seedAmazonCountryRoute({ countryId: scraped.countryId, priority: 3, proxyType: "direct", maxAttempts: 3 });
    const ignored = await seedAmazonCountry({ tld: "ie", scraped: false });
    await seedAmazonCountryRoute({ countryId: ignored.countryId });

    expect(await repository.getForScraping()).toEqual([
      {
        countryId: scraped.countryId,
        tld: "de",
        active: true,
        routes: [
          { id: high.id, priority: 3, proxyType: "direct", pdpSource: "aod", maxAttempts: 3 },
          { id: low.id, priority: 1, proxyType: "datacenter", pdpSource: "twister", maxAttempts: 6 },
        ],
      },
    ]);
  });

  it("rejects a second row for the same country with P2002", async () => {
    const { countryId } = await seedAmazonCountry();

    await expect(seedAmazonCountry({ countryId })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("rejects a price of a country without an Amazon country with P2003", async () => {
    const country = await seedCountry();

    await expect(seedPrice({ countryId: country.id })).rejects.toMatchObject({
      code: "P2003",
    });
  });

  it("deleting the country cascades to its Amazon country and prices", async () => {
    const { countryId } = await seedAmazonCountry();
    await seedPrice({ countryId });

    await prisma.country.delete({ where: { id: countryId } });

    expect(await repository.getAll()).toEqual([]);
    expect(await prisma.amazonAdPrice.count()).toBe(0);
  });
});
