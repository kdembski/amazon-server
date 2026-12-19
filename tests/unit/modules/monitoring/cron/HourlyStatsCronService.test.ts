import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CronJob } from "cron";
import { HourlyStatsCronService } from "@/modules/monitoring/cron/HourlyStatsCronService";
import { DiscordLogService } from "@/modules/monitoring/services/DiscordLogService";
import {
  fakeActivityCountService,
  fakeBusinessLogService,
  fakeSettingService,
  unitLogger,
} from "../../../../support/fakes";

vi.mock("cron", () => ({
  CronJob: vi.fn(function () {
    return { start: vi.fn() };
  }),
}));

const CHANNELS = [
  { id: 1, name: "outlier-50", token: "1/a", createdAt: new Date(), updatedAt: new Date() },
  { id: 2, name: "outlier-90", token: "2/b", createdAt: new Date(), updatedAt: new Date() },
  { id: 7, name: "hist", token: "7/c", createdAt: new Date(), updatedAt: new Date() },
];
const RULE_GROUPS = [
  [
    { channelId: 2, belowMedianPercent: 90 },
    { channelId: 1, belowMedianPercent: 50 },
  ],
  [{ channelId: 2, belowMedianPercent: 70, maxPln: 50 }, { channelId: 9, belowMedianPercent: 70 }],
];

const setup = () => {
  const sendHourly = vi.fn();
  const log = fakeBusinessLogService();
  const counter = fakeActivityCountService();
  const service = new HourlyStatsCronService(
    { sendHourly } as unknown as DiscordLogService,
    log.service,
    undefined,
    counter.service,
    fakeSettingService(
      { "countryOutlier.ruleGroups": RULE_GROUPS, "countryOutlier.minPrices": 4 },
      CHANNELS
    ).service
  );
  return { service, sendHourly, log, counter };
};

describe("HourlyStatsCronService", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T10:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("logs a failed run", async () => {
    const { service } = setup();
    const error = new Error("boom");
    vi.spyOn(service, "run").mockRejectedValue(error);

    service.schedule();

    const [, callback] = vi.mocked(CronJob).mock.calls[0] as unknown as [
      string,
      () => Promise<void>,
    ];
    await callback();
    expect(unitLogger().error).toHaveBeenCalledWith("HourlyStatsCronService", "Cron run failed", {
      error,
    });
  });

  it("schedules run() every full hour", () => {
    const { service } = setup();
    const run = vi.spyOn(service, "run").mockResolvedValue();

    service.schedule();

    const [expression, callback] = vi.mocked(CronJob).mock
      .calls[0] as unknown as [string, () => void];
    expect(expression).toBe("00 00 */1 * * *");
    callback();
    expect(run).toHaveBeenCalled();
    expect(vi.mocked(CronJob).mock.results[0].value.start).toHaveBeenCalled();
  });

  it("counts the events of every channel of the rule groups over the last hour", async () => {
    const { service, sendHourly, log, counter } = setup();
    log.getCount.mockImplementation((type: string, _from: Date, _to: Date, channel?: string) => {
      return Promise.resolve(type === "price_drop_sent" ? 70 : Number(channel) * 10);
    });
    counter.getCount.mockResolvedValue(5);
    counter.getCountWithMinPrices.mockResolvedValue(80);

    await service.run();

    const from = new Date("2026-06-01T09:00:00Z");
    const to = new Date("2026-06-01T10:00:00Z");
    expect(counter.getCount).toHaveBeenCalledWith("ad_scraped", from, to);
    expect(counter.getCountWithMinPrices).toHaveBeenCalledWith("ad_scraped", 4, from, to);
    expect(log.getCount).toHaveBeenCalledWith("price_drop_sent", from, to, "7");
    expect(sendHourly).toHaveBeenCalledWith(
      {
        scraped: 5,
        comparable: 80,
        minPrices: 4,
        priceDropChannels: [{ name: "hist", count: 70 }],
        channels: [
          { name: "outlier-90", count: 20 },
          { name: "outlier-50", count: 10 },
          { name: "#9", count: 90 },
        ],
      }
    );
  });

  it("sends only the scraped count without settings", async () => {
    const sendHourly = vi.fn();
    const counter = fakeActivityCountService();
    counter.getCount.mockResolvedValue(5);
    const service = new HourlyStatsCronService(
      { sendHourly } as unknown as DiscordLogService,
      fakeBusinessLogService().service,
      undefined,
      counter.service,
      fakeSettingService({
        "countryOutlier.ruleGroups": undefined,
        "countryOutlier.minPrices": undefined,
        "priceDrop.ruleGroups": undefined,
      }).service
    );

    await service.run();

    expect(counter.getCountWithMinPrices).not.toHaveBeenCalled();
    expect(sendHourly).toHaveBeenCalledWith(
      {
        scraped: 5,
        comparable: undefined,
        minPrices: undefined,
        priceDropChannels: [],
        channels: [],
      }
    );
  });

  it("names the price drop count after an unknown channel by its id", async () => {
    const sendHourly = vi.fn();
    const service = new HourlyStatsCronService(
      { sendHourly } as unknown as DiscordLogService,
      fakeBusinessLogService().service,
      undefined,
      fakeActivityCountService().service,
      fakeSettingService({ "priceDrop.ruleGroups": [[{ channelId: 12, dropPercent: 50 }]] }).service
    );

    await service.run();

    expect(sendHourly.mock.calls[0][0].priceDropChannels).toEqual([{ name: "#12", count: 0 }]);
  });

  it("logs the sent counts", async () => {
    const { service, sendHourly } = setup();

    await service.run();

    expect(unitLogger().info).toHaveBeenCalledWith("HourlyStatsCronService", "Hourly report sent", {
      counts: sendHourly.mock.calls[0][0],
    });
  });
});
