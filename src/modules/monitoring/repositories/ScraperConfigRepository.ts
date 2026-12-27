import { PrismaClient } from "@@prisma/PrismaClient";

const CONFIG_SELECT = { concurrency: true, rps: true, batchSize: true };

export class ScraperConfigRepository {
  private delegate;

  constructor(prisma = PrismaClient.getInstance()) {
    this.delegate = prisma.scraperConfig;
  }

  get(scraper: string) {
    return this.delegate.findUnique({
      where: { scraper },
      select: CONFIG_SELECT,
    });
  }

  getOrCreate(scraper: string) {
    return this.delegate.upsert({
      where: { scraper },
      create: { scraper },
      update: {},
      select: CONFIG_SELECT,
    });
  }

  getAll() {
    return this.delegate.findMany({ select: { scraper: true, concurrency: true, rps: true } });
  }
}
