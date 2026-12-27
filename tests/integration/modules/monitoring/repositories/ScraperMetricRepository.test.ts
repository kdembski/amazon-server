import _ from "lodash";
import { describe, expect, it } from "vitest";
import { ScraperMetricRepository } from "@/modules/monitoring/repositories/ScraperMetricRepository";
import { BatchDeleter } from "@/shared/common/repositories/BatchDeleter";
import { minute } from "../../../../support/dates";
import { prisma } from "../../../../support/integration/db";
import { seedAmazonCountry, seedCountry, seedScraperMetric } from "../../../../support/integration/seed";

const repository = new ScraperMetricRepository(prisma);
const hour = (n: number) => minute(n * 60).getTime() / 1000;

describe("ScraperMetricRepository (MySQL)", () => {
  it("createMany stores rows with and without labels", async () => {
    const base = {
      scraper: "amazon-pdp",
      site: "amazon" as const,
      type: "pdp",
      periodStart: minute(0),
      createdAt: minute(1),
    };

    const count = await repository.createMany([
      { ...base, metric: "requests", country: "de", outcome: "ok", value: 120 },
      { ...base, metric: "bytes_in", country: null, outcome: null, value: 1843200 },
    ]);

    expect(count).toBe(2);
    const rows = await prisma.scraperMetric.findMany({ orderBy: { id: "asc" } });
    expect(rows).toMatchObject([
      { metric: "requests", country: "de", outcome: "ok", value: 120 },
      { metric: "bytes_in", country: null, outcome: null, value: 1843200 },
    ]);
  });

  it("getSumByScraper sums per scraper, metric and outcome inside [from, to) for the KPI metrics only", async () => {
    await seedScraperMetric({ metric: "requests", outcome: "ok", value: 3, periodStart: minute(0) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", value: 4, periodStart: minute(1) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", value: 100, periodStart: minute(60) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", value: 9, periodStart: minute(5), scraper: "amazon-plp" });
    await seedScraperMetric({ metric: "bytes_in", outcome: null, value: 7, periodStart: minute(2) });
    await seedScraperMetric({ metric: "pending", outcome: null, value: 50, periodStart: minute(3) });

    const result = await repository.getSumByScraper({ from: minute(0), to: minute(60), hourly: false });

    expect(result).toHaveLength(3);
    expect(result).toEqual(
      expect.arrayContaining([
        { scraper: "amazon-pdp", metric: "requests", outcome: "ok", value: 7 },
        { scraper: "amazon-plp", metric: "requests", outcome: "ok", value: 9 },
        { scraper: "amazon-pdp", metric: "bytes_in", outcome: null, value: 7 },
      ])
    );
  });

  it("getCountryCodes maps every Amazon TLD to the ISO code of its country", async () => {
    await seedAmazonCountry({ tld: "co.uk", countryId: (await seedCountry({ code: "gb" })).id });
    await seedAmazonCountry({ tld: "de", countryId: (await seedCountry({ code: "de" })).id });

    expect(await repository.getCountryCodes()).toEqual({ "co.uk": "gb", de: "de" });
  });

  it("getSumByHourAnd sums per scraper or country, metric, outcome and UTC hour without the rows lacking the key", async () => {
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 3, periodStart: minute(0) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 4, periodStart: minute(30), scraper: "amazon-plp" });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 2, periodStart: minute(59) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "pl", value: 5, periodStart: minute(60) });
    await seedScraperMetric({ metric: "bytes_in", outcome: "proxy", value: 7, periodStart: minute(2) });
    await seedScraperMetric({ metric: "pending", outcome: null, country: "de", value: 50, periodStart: minute(3) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 100, periodStart: minute(120) });
    const part = { from: minute(0), to: minute(120), hourly: false };

    const countries = await repository.getSumByHourAnd("country", part);
    const scrapers = await repository.getSumByHourAnd("scraper", part);

    expect(countries).toHaveLength(2);
    expect(countries).toEqual(
      expect.arrayContaining([
        { group: "de", metric: "requests", outcome: "ok", hour: hour(0), value: 9 },
        { group: "pl", metric: "requests", outcome: "ok", hour: hour(1), value: 5 },
      ])
    );
    expect(scrapers).toHaveLength(4);
    expect(scrapers).toEqual(
      expect.arrayContaining([
        { group: "amazon-pdp", metric: "requests", outcome: "ok", hour: hour(0), value: 5 },
        { group: "amazon-plp", metric: "requests", outcome: "ok", hour: hour(0), value: 4 },
        { group: "amazon-pdp", metric: "bytes_in", outcome: "proxy", hour: hour(0), value: 7 },
      ])
    );
  });

  it("rollUpHour stores the hour's KPI sums once, and the hourly reads match the raw ones", async () => {
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 3, periodStart: minute(0) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "de", value: 4, periodStart: minute(59) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", country: "pl", value: 5, periodStart: minute(10) });
    await seedScraperMetric({ metric: "bytes_in", outcome: null, value: 7, periodStart: minute(2) });
    await seedScraperMetric({ metric: "pending", outcome: null, value: 50, periodStart: minute(3) });
    await seedScraperMetric({ metric: "requests", outcome: "ok", value: 100, periodStart: minute(60) });

    expect(await repository.rollUpHour(minute(0))).toBe(3);
    expect(await repository.rollUpHour(minute(0))).toBe(3);

    expect(await prisma.scraperMetricHourly.count()).toBe(3);
    expect(await prisma.scraperMetricHourly.findFirst({ where: { country: "de" } })).toMatchObject({
      site: "amazon",
      value: 7,
    });
    expect(await repository.getRolledUpUntil()).toEqual(minute(60));
    expect(await repository.getOldestPeriodStart()).toEqual(minute(0));
    const sort = <T>(rows: T[]) => _.sortBy(rows, (row) => JSON.stringify(row));
    const part = (hourly: boolean) => ({ from: minute(0), to: minute(60), hourly });
    const reads: ((hourly: boolean) => Promise<object[]>)[] = [
      (hourly) => repository.getSumByScraper(part(hourly)),
      (hourly) => repository.getSumByScraperAnd("country", part(hourly)),
      (hourly) => repository.getSumByHourAnd("scraper", part(hourly)),
      (hourly) => repository.getSumByHourAnd("country", part(hourly)),
    ];
    for (const read of reads) {
      expect(sort(await read(true))).toEqual(sort(await read(false)));
    }
  });

  it("deleteOlderThan removes hourly sums before the date", async () => {
    await seedScraperMetric({ periodStart: minute(0) });
    await seedScraperMetric({ periodStart: minute(60) });
    await repository.rollUpHour(minute(0));
    await repository.rollUpHour(minute(60));

    await repository.deleteOlderThan(minute(60));

    expect((await prisma.scraperMetricHourly.findMany()).map((row) => row.periodStart)).toEqual([
      minute(60),
    ]);
  });

  it("deleteOlderThan removes rows with periodStart strictly before the date across batches", async () => {
    const batchedRepository = new ScraperMetricRepository(prisma, new BatchDeleter(prisma, 2));
    await seedScraperMetric({ periodStart: minute(0) });
    await seedScraperMetric({ periodStart: minute(1) });
    await seedScraperMetric({ periodStart: minute(2) });
    const boundary = await seedScraperMetric({ periodStart: minute(3) });
    const later = await seedScraperMetric({ periodStart: minute(4) });

    expect(await batchedRepository.deleteOlderThan(minute(3))).toBe(3);
    expect((await prisma.scraperMetric.findMany()).map((r) => r.id)).toEqual([
      boundary.id,
      later.id,
    ]);
  });
});
