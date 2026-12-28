import { describe, expect, it, vi } from "vitest";
import { HourlyStatsCronService } from "@/modules/monitoring/cron/HourlyStatsCronService";
import { StatusReportService } from "@/modules/monitoring/services/StatusReportService";
import { seedBusinessLog } from "@tests/support/integration/seed";

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
const countryOutlier = (channel: string, createdAt: Date) =>
  seedBusinessLog({
    type: "country_outlier_sent",
    data: { asin: "B000SEED00", channel, prices: [] },
    createdAt,
  });

describe("HourlyStatsCronService (MySQL)", () => {
  it("counts each event type and country outlier channel from the last hour only, in the embed order", async () => {
    const sendHourly = vi.fn();
    const service = new HourlyStatsCronService(
      { sendHourly } as unknown as StatusReportService
    );
    await seedBusinessLog({ type: "ad_scraped", data: { count: 3, prices: { 2: 1, 4: 1, 5: 1 } }, createdAt: minutesAgo(30) });
    await seedBusinessLog({ type: "ad_scraped", data: { count: 2 }, createdAt: minutesAgo(50) });
    await seedBusinessLog({ type: "ad_scraped", data: { count: 7, prices: { 4: 7 } }, createdAt: minutesAgo(120) });
    // A single event from before the counts
    await seedBusinessLog({ type: "ad_scraped", createdAt: minutesAgo(20) });
    await countryOutlier("1", minutesAgo(59));
    await countryOutlier("6", minutesAgo(5));
    await countryOutlier("6", minutesAgo(6));
    await countryOutlier("2", minutesAgo(90));
    await seedBusinessLog({ type: "price_drop_sent", data: { channel: "7" }, createdAt: minutesAgo(10) });
    // Before price drop channels
    await seedBusinessLog({ type: "price_drop_sent", data: {}, createdAt: minutesAgo(15) });

    await service.run();

    // Channels in the order of the default rule groups
    expect(sendHourly).toHaveBeenCalledWith(
      {
        scraped: 6,
        comparable: 2,
        minPrices: 3,
        priceDropChannels: [{ name: "channel-7", count: 1 }],
        channels: [3, 2, 1, 4, 5, 6].map((id) => ({
          name: `channel-${id}`,
          count: { 1: 1, 6: 2 }[id] ?? 0,
        })),
      }
    );
  });
});
