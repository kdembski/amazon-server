import { Site } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ScraperMetricService } from "@/modules/monitoring/services/ScraperMetricService";
import { ScraperMetricRepository } from "@/modules/monitoring/repositories/ScraperMetricRepository";
import { ScraperMetricCreateMapper } from "@/modules/monitoring/mappers/ScraperMetricCreateMapper";
import { IdempotencyCache } from "@/shared/http/IdempotencyCache";
import { resetSingleton } from "../../../../support/fakes";

const setup = () => {
  const repository = {
    createMany: vi.fn().mockResolvedValue(2),
    deleteOlderThan: vi.fn().mockResolvedValue(7),
    getSumByScraper: vi.fn().mockResolvedValue([]),
    getSumByHourAnd: vi.fn().mockResolvedValue([]),
    getSumByScraperAnd: vi.fn().mockResolvedValue([]),
    getRolledUpUntil: vi.fn().mockResolvedValue(null),
    getCountryCodes: vi.fn().mockResolvedValue({}),
  };
  const mapper = {
    toCreateInputs: vi.fn().mockReturnValue([{ a: 1 }, { a: 2 }]),
  };
  resetSingleton(IdempotencyCache);
  return {
    repository,
    mapper,
    service: new ScraperMetricService(
      repository as unknown as ScraperMetricRepository,
      mapper as unknown as ScraperMetricCreateMapper,
      IdempotencyCache.getInstance()
    ),
  };
};

const dto = (metrics: { metric: string; value: number }[]) => ({
  site: "amazon" as Site,
  type: "pdp",
  periodStart: "2026-10-18T10:00:00.000Z",
  metrics,
});

describe("ScraperMetricService", () => {
  it("add maps the dto and returns the stored count", async () => {
    const { service, repository, mapper } = setup();
    const body = dto([{ metric: "requests", value: 1 }]);

    expect(await service.add("amazon-pdp", body)).toBe(2);

    expect(mapper.toCreateInputs).toHaveBeenCalledWith("amazon-pdp", body);
    expect(repository.createMany).toHaveBeenCalledWith([{ a: 1 }, { a: 2 }]);
  });

  it("add stores the metrics of a key once", async () => {
    const { service, repository } = setup();
    const body = dto([{ metric: "requests", value: 1 }]);

    expect(await service.add("amazon-pdp", body, "metrics-1")).toBe(2);
    expect(await service.add("amazon-pdp", body, "metrics-1")).toBe(2);
    await service.add("amazon-pdp", body, "metrics-2");

    expect(repository.createMany).toHaveBeenCalledTimes(2);
  });

  it("add returns 0 without touching the repository when there are no metrics", async () => {
    const { service, repository, mapper } = setup();
    mapper.toCreateInputs.mockReturnValue([]);

    expect(await service.add("amazon-pdp", dto([]))).toBe(0);

    expect(repository.createMany).not.toHaveBeenCalled();
  });

  it("deleteOlderThan delegates to the repository", async () => {
    const { service, repository } = setup();
    const date = new Date(5);

    expect(await service.deleteOlderThan(date)).toBe(7);

    expect(repository.deleteOlderThan).toHaveBeenCalledWith(date);
  });

  describe("getSummaries", () => {
    const from = new Date("2026-10-18T10:00:00Z");
    const to = new Date("2026-10-18T11:00:00Z");
    const previous = new Date("2026-10-18T09:00:00Z");

    type Sum = {
      scraper: string;
      metric: string;
      outcome: string | null;
      value: number;
    };
    const sum = (
      metric: string,
      outcome: string | null,
      value: number,
      scraper = "amazon-pdp"
    ): Sum => ({ scraper, metric, outcome, value });

    const currentSums = (scraper = "amazon-pdp") => [
      sum("requests", "ok", 900, scraper),
      sum("requests", "timeout", 50, scraper),
      sum("requests", "http_404", 30, scraper),
      sum("requests", "http_503", 20, scraper),
      sum("responses", "data", 800, scraper),
      sum("responses", "no_data", 50, scraper),
      sum("responses", "captcha", 40, scraper),
      sum("responses", "invalid", 10, scraper),
      sum("responses", "parse_error", 10, scraper),
      sum("connections", null, 200, scraper),
      sum("bytes_in", null, 20_480_000, scraper),
      sum("bytes_out", null, 1_024_000, scraper),
      sum("items", "data", 800, scraper),
      sum("items", "no_data", 50, scraper),
      sum("items", "deleted", 10, scraper),
      sum("items", "given_up", 5, scraper),
      sum("item_attempts", "data", 900, scraper),
      sum("item_attempts", "no_data", 60, scraper),
      sum("item_attempts", "deleted", 10, scraper),
      sum("item_attempts", "given_up", 75, scraper),
    ];

    const arrange = (current: Sum[], earlier: Sum[]) => {
      const ctx = setup();
      ctx.repository.getSumByScraper.mockImplementation(async (part: { from: Date }) =>
        part.from.getTime() === from.getTime() ? current : earlier
      );
      return ctx;
    };

    it("computes the KPIs of the window against the previous window", async () => {
      const { service, repository } = arrange(currentSums(), [
        sum("items", "data", 720),
        sum("requests", "ok", 400),
      ]);

      const result = await service.getSummaries({ from, to });

      expect(repository.getSumByScraper).toHaveBeenCalledWith({ from, to, hourly: false });
      expect(repository.getSumByScraper).toHaveBeenCalledWith({ from: previous, to: from, hourly: false });
      expect(result).toHaveLength(1);
      const summary = result[0];
      expect(summary.scraper).toBe("amazon-pdp");
      expect(summary.itemsPerSecond).toBeCloseTo(860 / 3600);
      expect(summary.itemsPerSecondDiff).toBeCloseTo(140 / 3600);
      expect(summary.requests).toBe(1000);
      expect(summary.wastedPercent).toBeCloseTo(13);
      expect(summary.captchaPercent).toBeCloseTo(4);
      expect(summary.kbPerItem).toBeCloseTo(26.25);
      expect(summary.reusePercent).toBeCloseTo(80);
      expect(summary.attemptsPerItem).toBeCloseTo(1045 / 865);
      expect(summary.bytesIn).toBe(20_480_000);
      expect(summary.bytesOut).toBe(1_024_000);
      expect(summary.connections).toBe(200);
      expect(summary.previousRequests).toBe(400);
    });

    it("sums the traffic in both directions per route, proxy and direct", async () => {
      const { service } = arrange(
        [
          sum("bytes_in", "proxy", 3000),
          sum("bytes_out", "proxy", 500),
          sum("bytes_in", "direct4", 9000),
          sum("bytes_out", "direct6", 900),
        ],
        [sum("bytes_in", "proxy", 1000), sum("bytes_in", "direct4", 7000)]
      );

      const [summary] = await service.getSummaries({ from, to });

      expect(summary.proxyBytes).toBe(3500);
      expect(summary.previousProxyBytes).toBe(1000);
      expect(summary.directBytes).toBe(9900);
      expect(summary.previousDirectBytes).toBe(7000);
      expect(summary.bytesIn).toBe(12_000);
    });

    it("uses the whole speed as the diff when the scraper was missing in the previous window", async () => {
      const { service } = arrange(currentSums(), []);

      const [summary] = await service.getSummaries({ from, to });

      expect(summary.itemsPerSecondDiff).toBeCloseTo(summary.itemsPerSecond);
    });

    it("omits scrapers that only exist in the previous window", async () => {
      const { service } = arrange([], [sum("items", "data", 720)]);

      expect(await service.getSummaries({ from, to })).toEqual([]);
    });

    it("zeroes the ratios and nulls the per-item values when only connections exist", async () => {
      const { service } = arrange([sum("connections", null, 5)], []);

      const [summary] = await service.getSummaries({ from, to });

      expect(summary).toEqual({
        scraper: "amazon-pdp",
        itemsPerSecond: 0,
        itemsPerSecondDiff: 0,
        requests: 0,
        wastedPercent: 0,
        captchaPercent: 0,
        kbPerItem: null,
        reusePercent: 0,
        attemptsPerItem: null,
        bytesIn: 0,
        bytesOut: 0,
        connections: 5,
        previousRequests: 0,
        proxyBytes: 0,
        previousProxyBytes: 0,
        directBytes: 0,
        previousDirectBytes: 0,
      });
    });

    it("clamps reuse at 0 when connections exceed requests", async () => {
      const { service } = arrange(
        [sum("requests", "ok", 10), sum("connections", null, 20)],
        []
      );

      const [summary] = await service.getSummaries({ from, to });

      expect(summary.reusePercent).toBe(0);
    });

    it("sorts the summaries by scraper", async () => {
      const { service } = arrange(
        [...currentSums("amazon-plp"), ...currentSums("amazon-pdp")],
        []
      );

      const result = await service.getSummaries({ from, to });

      expect(result.map((s) => s.scraper)).toEqual(["amazon-pdp", "amazon-plp"]);
    });
  });

  describe("getBreakdown", () => {
    const from = new Date("2026-10-18T10:00:00Z");
    const to = new Date("2026-10-18T11:00:00Z");
    const row = (scraper: string, group: string | null, metric: string, outcome: string | null, value: number) => ({
      scraper,
      group,
      metric,
      outcome,
      value,
    });

    it("summarizes every scraper and group, sorted, without the rows lacking a group", async () => {
      const { service, repository } = setup();
      repository.getSumByScraperAnd.mockResolvedValue([
        row("b", "de", "requests", "ok", 10),
        row("a", "pl", "requests", "ok", 30),
        row("a", "de", "requests", "ok", 90),
        row("a", "de", "responses", "captcha", 9),
        row("a", "de", "items", "data", 3600),
        row("a", null, "connections", null, 50),
      ]);

      const result = await service.getBreakdown({ from, to }, "country");

      expect(repository.getSumByScraperAnd).toHaveBeenCalledWith("country", { from, to, hourly: false });
      expect(result.map(({ scraper, group }) => [scraper, group])).toEqual([
        ["a", "de"],
        ["a", "pl"],
        ["b", "de"],
      ]);
      expect(result[0]).toMatchObject({
        itemsPerSecond: 1,
        requests: 90,
        captchaPercent: 10,
        connections: 0,
      });
    });
  });

  describe("getSeries", () => {
    const h = (n: number) => Date.parse("2026-10-18T10:00:00Z") / 1000 + n * 3600;
    const row = (
      hour: number,
      metric: string,
      outcome: string | null,
      value: number,
      group = "amazon-pdp"
    ) => ({ group, metric, outcome, hour, value });

    it("summarizes every scraper per hour, sorted by scraper and hour", async () => {
      const { service, repository } = setup();
      repository.getSumByHourAnd.mockResolvedValue([
        row(h(1), "requests", "ok", 10, "b"),
        row(h(1), "requests", "ok", 80),
        row(h(1), "requests", "timeout", 20),
        row(h(1), "responses", "captcha", 5),
        row(h(1), "items", "data", 3600),
        row(h(1), "items", "given_up", 360),
        row(h(0), "requests", "ok", 1),
      ]);
      const range = {
        from: new Date("2026-10-18T10:00:00Z"),
        to: new Date("2026-10-18T12:00:00Z"),
      };

      const series = await service.getSeries(range);

      expect(repository.getSumByHourAnd).toHaveBeenCalledWith("scraper", { ...range, hourly: false });
      expect(series.map((s) => s.scraper)).toEqual(["amazon-pdp", "b"]);
      expect(series[0].points.map((p) => p.t)).toEqual([
        "2026-10-18T10:00:00.000Z",
        "2026-10-18T11:00:00.000Z",
      ]);
      expect(series[0].points[1]).toEqual({
        t: "2026-10-18T11:00:00.000Z",
        itemsPerSecond: 1,
        wastedPercent: 25,
        captchaPercent: 5,
        requests: 100,
      });
    });

    it("divides by the part of an edge hour inside the range", async () => {
      const { service, repository } = setup();
      repository.getSumByHourAnd.mockResolvedValue([row(h(0), "items", "data", 1800)]);

      const [series] = await service.getSeries({
        from: new Date("2026-10-18T10:30:00Z"),
        to: new Date("2026-10-18T11:00:00Z"),
      });

      expect(series.points[0].itemsPerSecond).toBe(1);
    });

    it("summarize returns zeros for an hour without requests", async () => {
      const { service, repository } = setup();
      repository.getSumByHourAnd.mockResolvedValue([row(h(0), "items", "data", 36)]);

      const [series] = await service.getSeries({
        from: new Date("2026-10-18T10:00:00Z"),
        to: new Date("2026-10-18T11:00:00Z"),
      });

      expect(series.points[0]).toMatchObject({ wastedPercent: 0, captchaPercent: 0, requests: 0 });
    });

    it("reads the rolled-up whole hours from the hourly sums and adds the raw edges", async () => {
      const { service, repository } = setup();
      repository.getRolledUpUntil.mockResolvedValue(new Date("2026-10-18T12:00:00Z"));
      repository.getSumByHourAnd.mockImplementation(async (_by: string, { hourly }: { hourly: boolean }) =>
        hourly ? [row(h(1), "requests", "ok", 30)] : [row(h(0), "requests", "ok", 1)]
      );
      const at = (time: string) => new Date(`2026-10-18T${time}Z`);

      const [series] = await service.getSeries({ from: at("10:30:00"), to: at("12:30:00") });

      expect(repository.getSumByHourAnd.mock.calls).toEqual([
        ["scraper", { from: at("10:30:00"), to: at("11:00:00"), hourly: false }],
        ["scraper", { from: at("11:00:00"), to: at("12:00:00"), hourly: true }],
        ["scraper", { from: at("12:00:00"), to: at("12:30:00"), hourly: false }],
      ]);
      expect(series.points.map((p) => [p.t, p.requests])).toEqual([
        ["2026-10-18T10:00:00.000Z", 2],
        ["2026-10-18T11:00:00.000Z", 30],
      ]);
    });
  });

  describe("getCountSeries", () => {
    const h = (n: number) => Date.parse("2026-10-18T10:00:00Z") / 1000 + n * 3600;
    const row = (
      hour: number,
      metric: string,
      outcome: string | null,
      value: number,
      group = "de"
    ) => ({ group, metric, outcome, hour, value });

    it("returns the counts per scraper and per country, each per hour and sorted", async () => {
      const { service, repository } = setup();
      repository.getSumByHourAnd.mockImplementation(async (by: string) =>
        by === "country" ? countryRows : [row(h(0), "requests", "ok", 3, "amazon-pdp")]
      );
      const countryRows = [
        row(h(0), "requests", "ok", 7, "pl"),
        row(h(1), "requests", "ok", 80),
        row(h(1), "requests", "http_503", 15),
        row(h(1), "requests", "timeout", 5),
        row(h(1), "responses", "captcha", 4),
        row(h(1), "items", "data", 50),
        row(h(1), "item_attempts", "data", 60),
        row(h(1), "bytes_in", "proxy", 300),
        row(h(1), "bytes_out", "proxy", 30),
        row(h(1), "bytes_in", "direct4", 200),
        row(h(1), "bytes_out", "direct6", 20),
        row(h(0), "requests", "ok", 1),
      ];
      const range = {
        from: new Date("2026-10-18T10:00:00Z"),
        to: new Date("2026-10-18T12:00:00Z"),
      };

      const result = await service.getCountSeries(range);
      const series = result.country;

      expect(repository.getSumByHourAnd).toHaveBeenCalledWith("scraper", { ...range, hourly: false });
      expect(repository.getSumByHourAnd).toHaveBeenCalledWith("country", { ...range, hourly: false });
      expect(result.scraper).toEqual([
        { group: "amazon-pdp", points: [expect.objectContaining({ requests: 3 })] },
      ]);
      expect(series.map((s) => s.group)).toEqual(["de", "pl"]);
      expect(series[0].points.map((p) => p.t)).toEqual([
        "2026-10-18T10:00:00.000Z",
        "2026-10-18T11:00:00.000Z",
      ]);
      expect(series[0].points[1]).toEqual({
        t: "2026-10-18T11:00:00.000Z",
        requests: 100,
        wasted: 24,
        captcha: 4,
        http503: 15,
        items: 50,
        itemAttempts: 60,
        proxyBytes: 330,
        directBytes: 220,
      });
    });

    it("adds the ISO country code to every country series it knows", async () => {
      const { service, repository } = setup();
      repository.getSumByHourAnd.mockImplementation(async (by: string) =>
        by === "country"
          ? [row(h(0), "requests", "ok", 1, "co.uk"), row(h(0), "requests", "ok", 1, "xx")]
          : [row(h(0), "requests", "ok", 1, "amazon-pdp")]
      );
      repository.getCountryCodes.mockResolvedValue({ "co.uk": "gb" });

      const result = await service.getCountSeries({
        from: new Date("2026-10-18T10:00:00Z"),
        to: new Date("2026-10-18T11:00:00Z"),
      });

      expect(result.country.map((s) => [s.group, s.countryCode])).toEqual([
        ["co.uk", "gb"],
        ["xx", undefined],
      ]);
      expect(result.scraper[0]).not.toHaveProperty("countryCode");
    });
  });
});
