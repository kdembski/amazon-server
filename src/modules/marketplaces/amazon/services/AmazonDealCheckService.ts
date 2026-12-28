import { Prisma } from "@prisma/client";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonAdMessageBuilder";
import { AmazonDealCheckMessageBuilder } from "@/modules/marketplaces/amazon/builders/AmazonDealCheckMessageBuilder";
import { AmazonDealCheckAnalyzer } from "@/modules/marketplaces/amazon/services/AmazonDealCheckAnalyzer";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckPrice,
} from "@/modules/marketplaces/amazon/types/deal-check.types";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { ConcurrencyQueue } from "@/shared/common/utils/ConcurrencyQueue";

interface DealCheckResult {
  answer: DealCheckAnswer;
  analysis: DealCheckAnalysis;
}

// prices and countries: the prices and the country texts of the alert the deal check was asked for
interface DealCheckWaiter {
  prices: DealCheckPrice[];
  countries: string[];
  channelId: number;
}

// One analysis at a time for all reporters; alerts of an ad already queued share its analysis.
export class AmazonDealCheckService {
  private static instance: AmazonDealCheckService;
  private waiters = new Map<string, DealCheckWaiter[]>();
  private analyzer;
  private discord;
  private businessLogService;
  private logger;
  private queue;
  private settings;
  private calculator;
  private messageBuilder;
  private adBuilder;

  constructor(
    analyzer = new AmazonDealCheckAnalyzer(),
    discord = new DiscordChannelService(),
    businessLogService = new BusinessLogService(),
    logger = SystemLogService.getInstance(),
    queue = new ConcurrencyQueue(1),
    settings = new SettingService(),
    calculator = new AmazonDealCheckCalculator(),
    messageBuilder = new AmazonDealCheckMessageBuilder(),
    adBuilder = new AmazonAdMessageBuilder()
  ) {
    this.analyzer = analyzer;
    this.discord = discord;
    this.businessLogService = businessLogService;
    this.logger = logger;
    this.queue = queue;
    this.settings = settings;
    this.calculator = calculator;
    this.messageBuilder = messageBuilder;
    this.adBuilder = adBuilder;
  }

  public static getInstance(): AmazonDealCheckService {
    if (!AmazonDealCheckService.instance) {
      AmazonDealCheckService.instance = new AmazonDealCheckService();
    }

    return AmazonDealCheckService.instance;
  }

  check(ad: AmazonAdSelectDto, prices: DealCheckPrice[], countries: string[], channelId: number) {
    const waiters = this.waiters.get(ad.asin);
    if (waiters) {
      waiters.push({ prices, countries, channelId });
      return;
    }

    this.waiters.set(ad.asin, [{ prices, countries, channelId }]);
    this.queue.add(() => this.run(ad));
  }

  private async run(ad: AmazonAdSelectDto) {
    const result = await this.getResult(ad);
    const waiters = this.waiters.get(ad.asin)!;
    this.waiters.delete(ad.asin);

    if (result) await this.logDone(ad, result);
    if (result?.answer.verdict === "NIE") return;

    for (const waiter of waiters) await this.post(ad, waiter, result);
  }

  private async getResult(ad: AmazonAdSelectDto): Promise<DealCheckResult | undefined> {
    try {
      const commission = await this.settings.get("dealCheck.commissionPercent");
      if (commission === undefined) return;

      const analysis = await this.analyzer.getAnalysis(ad);
      if (!analysis) return;

      // Read after the analysis, so the alerts added meanwhile count too
      const prices = this.waiters.get(ad.asin)!.flatMap((waiter) => waiter.prices);
      const cost = await this.calculator.getCost(prices);
      return { answer: this.calculator.getAnswer(analysis, cost, commission), analysis };
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Deal check of ${ad.asin} failed`, { asin: ad.asin, error });
    }
  }

  private async logDone(ad: AmazonAdSelectDto, { answer, analysis }: DealCheckResult) {
    const { offers, usage, sources } = analysis;

    try {
      await this.businessLogService.creatable.create({
        type: "deal_check_done",
        marketplace: "amazon",
        data: {
          asin: ad.asin,
          name: ad.name,
          ...answer,
          offers: offers as unknown as Prisma.InputJsonArray,
          usage,
          sources: sources as unknown as Prisma.InputJsonObject,
        },
      });
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Logging the deal check of ${ad.asin} failed`, {
        asin: ad.asin,
        error,
      });
    }
  }

  // Without an answer the rule still caught the listing, so the channel gets the alert alone.
  private async post(ad: AmazonAdSelectDto, { countries, channelId }: DealCheckWaiter, result?: DealCheckResult) {
    const context = { asin: ad.asin };
    try {
      const message = result
        ? this.messageBuilder.build(ad, countries, result.answer, result.analysis)
        : this.adBuilder.build(ad, { countries });
      await this.discord.send(channelId, message, context);
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Posting the deal check of ${ad.asin} failed`, {
        ...context,
        channelId,
        error,
      });
    }
  }
}
