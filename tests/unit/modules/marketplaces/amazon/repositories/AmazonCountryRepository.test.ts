import { describe, expect, it } from "vitest";
import { AmazonCountryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonCountryRepository";
import { fakePrisma } from "@tests/support/fakes";

const setup = () => {
  const db = fakePrisma();
  return {
    repository: new AmazonCountryRepository(db.prisma),
    delegate: db.amazonCountry,
  };
};

describe("AmazonCountryRepository", () => {
  it("reads all and the scraped ones", async () => {
    const { repository, delegate } = setup();

    await repository.getAll();
    await repository.getForScraping();

    expect(delegate.findMany).toHaveBeenCalledWith();
    expect(delegate.findMany).toHaveBeenCalledWith({
      where: { scraped: true },
      select: {
        countryId: true,
        tld: true,
        active: true,
        routes: {
          select: { id: true, priority: true, proxyType: true, pdpSource: true, maxAttempts: true },
          orderBy: { priority: "desc" },
        },
      },
    });
  });

  it("getCountryCodes maps every TLD to the ISO code of its country", async () => {
    const { repository, delegate } = setup();
    delegate.findMany.mockResolvedValue([{ tld: "co.uk", country: { code: "gb" } }]);

    expect(await repository.getCountryCodes()).toEqual({ "co.uk": "gb" });
  });

  it("writes by country id", async () => {
    const { repository, delegate } = setup();
    const data = {
      countryId: 1,
      tld: "de",
      scraped: true,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await repository.create(data);
    await repository.update(2, { tld: "x" });

    expect(delegate.create).toHaveBeenCalledWith({ data });
    expect(delegate.update).toHaveBeenCalledWith({
      where: { countryId: 2 },
      data: { tld: "x" },
    });
  });
});
