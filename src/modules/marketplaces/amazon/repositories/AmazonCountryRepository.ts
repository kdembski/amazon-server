import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";
import { CountryCodeSourceI } from "@/modules/monitoring/interfaces/CountryCodeSourceI";

export class AmazonCountryRepository implements CountryCodeSourceI {
  private delegate;

  constructor(prisma = PrismaClient.getInstance()) {
    this.delegate = prisma.amazonCountry;
  }

  getAll() {
    return this.delegate.findMany();
  }

  getForScraping() {
    return this.delegate.findMany({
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
  }

  // ISO country codes by TLD
  async getCountryCodes() {
    const countries = await this.delegate.findMany({
      select: { tld: true, country: { select: { code: true } } },
    });

    return Object.fromEntries(countries.map(({ tld, country }) => [tld, country.code]));
  }

  create(data: Prisma.AmazonCountryUncheckedCreateInput) {
    return this.delegate.create({ data });
  }

  update(countryId: number, data: Prisma.AmazonCountryUncheckedUpdateInput) {
    return this.delegate.update({ where: { countryId }, data });
  }
}
