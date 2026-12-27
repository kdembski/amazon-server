import { describe, expect, it } from "vitest";
import { ActivityCountFlushCronService } from "@/modules/monitoring/cron/ActivityCountFlushCronService";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { prisma } from "../../../../support/integration/db";

describe("ActivityCountFlushCronService (MySQL)", () => {
  it("stores the counted events once and they show up in the count", async () => {
    const counts = new ActivityCountService();
    counts.increment("ad_scraped", "amazon", [1, 2, 3, 4]);
    counts.increment("ad_scraped", "amazon", [1, 2]);

    await new ActivityCountFlushCronService().run();
    await new ActivityCountFlushCronService().run();

    expect(await prisma.businessLog.findMany()).toMatchObject([
      { type: "ad_scraped", marketplace: "amazon", data: { count: 2, prices: { 2: 1, 4: 1 }, countries: { 1: 2, 2: 2, 3: 1, 4: 1 } } },
    ]);
    // createdAt is rounded up to 10 ms, so "now" can be earlier than the stored row
    const to = new Date(Date.now() + 1000);
    expect((await counts.getScrapedCounts(undefined, { from: new Date(0), to })).scraped).toBe(2);
    expect(await counts.getCountWithMinPrices("ad_scraped", 4, new Date(0), to)).toBe(1);
  });
});
