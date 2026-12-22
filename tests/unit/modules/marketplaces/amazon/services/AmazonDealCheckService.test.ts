import { describe, expect, it, vi } from "vitest";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";
import { AmazonDealCheckService } from "@/modules/marketplaces/amazon/services/AmazonDealCheckService";
import { SettingKey, Settings } from "@/modules/settings/types/settings";
import { ConcurrencyQueue } from "@/shared/utils/ConcurrencyQueue";
import { buildAd } from "../../../../../support/factories";
import {
  fakeBusinessLogService,
  fakeDiscordChannelService,
  fakeSettingService,
  fakeSystemLogService,
  resetSingleton,
} from "../../../../../support/fakes";

const setup = (output: object | Error | undefined, settings: { [K in SettingKey]?: Settings[K] | undefined } = {}) => {
  const run =
    output instanceof Error
      ? vi.fn().mockRejectedValue(output)
      : vi.fn().mockResolvedValue(output && { output, offers, usage, sources });
  const log = fakeBusinessLogService();
  const discord = fakeDiscordChannelService();
  const logger = fakeSystemLogService();
  const tasks: Promise<unknown>[] = [];
  const queue = { add: vi.fn((task: (waitedMs: number) => Promise<unknown>) => tasks.push(task(0))) };
  const service = new AmazonDealCheckService(
    { getAnalysis: run } as never,
    discord.service,
    log.service,
    logger.service,
    queue as unknown as ConcurrencyQueue,
    fakeSettingService(settings).service,
    new AmazonDealCheckCalculator({ getPlnRates: vi.fn().mockResolvedValue([]) } as never)
  );
  return { service, run, log, discord, logger, flush: () => Promise.all(tasks) };
};

const usage = { product: { turns: 1 }, filter: { turns: 1 }, valuation: { turns: 2 } };
const offers = [
  { name: "Bosch", price: 289, marketplace: "allegro", url: "https://c.test/1", site: "Ceneo", quantity: 1, match: 5, credibility: 5 },
];
const sources = { details: null, offers: [...offers, { name: "Etui Bosch", price: 19, site: "Allegro" }] };
const ad = buildAd({ asin: "B000TEST01", name: "Bosch drill" });
const alert = { title: "Bosch drill" };
const prices = [
  { value: 89.4, currency: "PLN" },
  { value: 200, currency: "PLN" },
];
const output = (overrides: object = {}) => ({
  queries: ["bosch gsr 12v-15"],
  quantity: 1,
  estimate: [289],
  reasoning: "Cena z Allegro zgodna z szacunkiem.",
  ...overrides,
});

describe("AmazonDealCheckService", () => {
  it("logs the answer with the computed verdict and numbers and sends the alert with the analysis", async () => {
    const { service, log, discord, flush } = setup(output());

    service.check(ad, prices, alert, 5);
    await flush();

    const computed = { price: 289, sale: 289, verdict: "KUPUJ", cost: 89.4, profit: 167.81, roi: 187.7, commission: 11 };
    expect(log.create).toHaveBeenCalledWith({
      type: "deal_check_done",
      marketplace: "amazon",
      data: { asin: "B000TEST01", name: "Bosch drill", ...output(), ...computed, offers, usage, sources },
    });
    expect(discord.send).toHaveBeenCalledWith(
      5,
      {
        embeds: [
          {
            author: { name: "✅ KUPUJ" },
            title: "Bosch drill",
            description:
              "[Google](https://www.google.com/search?q=bosch+gsr+12v-15)\u2002\u2009" +
              "[Allegro](https://allegro.pl/listing?string=bosch+gsr+12v-15&order=p)",
            fields: [{ name: "Wycena: 289.00 zł", value: "-# [289.00 zł](https://c.test/1), 289.00 zł\\*" }],
          },
        ],
      },
      { asin: "B000TEST01" }
    );
  });

  it("logs the answer and sends nothing when the verdict is NIE", async () => {
    const { service, log, discord, flush } = setup(output());

    service.check(ad, [{ value: 300, currency: "PLN" }], alert, 5);
    await flush();

    expect(log.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ verdict: "NIE" }) })
    );
    expect(discord.send).not.toHaveBeenCalled();
  });

  it("sends the alert alone without analysing when dealCheck.commissionPercent is missing", async () => {
    const { service, run, log, discord, flush } = setup(output(), { "dealCheck.commissionPercent": undefined });

    service.check(ad, prices, alert, 5);
    await flush();

    expect(run).not.toHaveBeenCalled();
    expect(log.create).not.toHaveBeenCalled();
    expect(discord.send).toHaveBeenCalledWith(5, { embeds: [alert] }, { asin: "B000TEST01" });
  });

  it("sends the alert alone and logs nothing when the analysis has no answer", async () => {
    const { service, run, log, discord, flush } = setup(undefined);

    service.check(ad, prices, alert, 5);
    await flush();

    expect(run).toHaveBeenCalledWith(ad);
    expect(log.create).not.toHaveBeenCalled();
    expect(discord.send).toHaveBeenCalledWith(5, { embeds: [alert] }, { asin: "B000TEST01" });
  });

  it("logs an error and sends the alert alone when the analysis fails", async () => {
    const error = new Error("timeout");
    const { service, discord, log, logger, flush } = setup(error);

    service.check(ad, prices, alert, 5);
    await flush();

    expect(discord.send).toHaveBeenCalledWith(5, { embeds: [alert] }, { asin: "B000TEST01" });
    expect(log.create).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckService", "Deal check of B000TEST01 failed", {
      asin: "B000TEST01",
      error,
    });
  });

  it("analyses an ad once and posts its alerts to every channel that asked meanwhile", async () => {
    const { service, run, log, discord, flush } = setup(output());
    const other = { title: "Price drop" };

    service.check(ad, prices, alert, 5);
    service.check(ad, prices, other, 9);
    await flush();

    expect(run).toHaveBeenCalledTimes(1);
    expect(log.create).toHaveBeenCalledTimes(1);
    const sent = (title: string) => ({ embeds: [expect.objectContaining({ title, author: { name: "✅ KUPUJ" } })] });
    expect(discord.send).toHaveBeenNthCalledWith(1, 5, sent("Bosch drill"), { asin: "B000TEST01" });
    expect(discord.send).toHaveBeenNthCalledWith(2, 9, sent("Price drop"), { asin: "B000TEST01" });
  });

  it("analyses the ad again once the previous analysis has finished", async () => {
    const { service, run, flush } = setup(output());

    service.check(ad, prices, alert, 5);
    await flush();
    service.check(ad, prices, alert, 9);
    await flush();

    expect(run).toHaveBeenCalledTimes(2);
  });

  it("logs an error and still posts to the other channels when posting fails", async () => {
    const error = new Error("discord down");
    const { service, discord, logger, flush } = setup(output());
    discord.send.mockRejectedValueOnce(error);

    service.check(ad, prices, alert, 5);
    service.check(ad, prices, alert, 9);
    await flush();

    expect(logger.error).toHaveBeenCalledWith(
      "AmazonDealCheckService",
      "Posting the deal check of B000TEST01 failed",
      { asin: "B000TEST01", channelId: 5, error }
    );
    expect(discord.send).toHaveBeenCalledTimes(2);
  });

  it("logs an error and still posts when logging the analysis fails", async () => {
    const error = new Error("db down");
    const { service, log, discord, logger, flush } = setup(output());
    log.create.mockRejectedValueOnce(error);

    service.check(ad, prices, alert, 5);
    await flush();

    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckService", "Logging the deal check of B000TEST01 failed", {
      asin: "B000TEST01",
      error,
    });
    expect(discord.send).toHaveBeenCalledTimes(1);
  });

  it("shares one instance", () => {
    resetSingleton(AmazonDealCheckService);

    expect(AmazonDealCheckService.getInstance()).toBe(AmazonDealCheckService.getInstance());
  });
});
