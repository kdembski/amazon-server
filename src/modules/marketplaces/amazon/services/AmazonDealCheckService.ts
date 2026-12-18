import { Prisma } from "@prisma/client";
import { APIEmbed } from "discord.js";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";
import { AmazonDealCheckEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckEmbedBuilder";
import { AmazonDealCheckAnalyzer } from "@/modules/marketplaces/amazon/services/AmazonDealCheckAnalyzer";
import {
  DealCheckAnalysis,
  DealCheckAnswer,
  DealCheckPrice,
  DealCheckWaiter,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { ConcurrencyQueue } from "@/shared/utils/ConcurrencyQueue";

interface DealCheckResult {
  answer: DealCheckAnswer;
  analysis: DealCheckAnalysis;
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
  private embedBuilder;

  constructor(
    analyzer = new AmazonDealCheckAnalyzer(),
    discord = new DiscordChannelService(),
    businessLogService = new BusinessLogService(),
    logger = SystemLogService.getInstance(),
    queue = new ConcurrencyQueue(1),
    settings = new SettingService(),
    calculator = new AmazonDealCheckCalculator(),
    embedBuilder = new AmazonDealCheckEmbedBuilder()
  ) {
    this.analyzer = analyzer;
    this.discord = discord;
    this.businessLogService = businessLogService;
    this.logger = logger;
    this.queue = queue;
    this.settings = settings;
    this.calculator = calculator;
    this.embedBuilder = embedBuilder;
  }

  public static getInstance(): AmazonDealCheckService {
    if (!AmazonDealCheckService.instance) {
      AmazonDealCheckService.instance = new AmazonDealCheckService();
    }

    return AmazonDealCheckService.instance;
  }

  check(ad: AmazonAdSelectDto, prices: DealCheckPrice[], alert: APIEmbed, channelId: number) {
    const waiters = this.waiters.get(ad.asin);
    if (waiters) {
      waiters.push({ alert, channelId });
      return;
    }

    this.waiters.set(ad.asin, [{ alert, channelId }]);
    this.queue.add(() => this.run(ad, prices));
  }

  private async run(ad: AmazonAdSelectDto, prices: DealCheckPrice[]) {
    const result = await this.getAnswer(ad, prices);
    const waiters = this.waiters.get(ad.asin)!;
    this.waiters.delete(ad.asin);
    if (result) await this.logDone(ad, result.answer, result.analysis);
    if (result?.answer.verdict === "NIE") return;
    for (const { alert, channelId } of waiters) {
      await this.post(ad, alert, channelId, result);
    }
  }

  private async getAnswer(ad: AmazonAdSelectDto, prices: DealCheckPrice[]) {
    try {
      const commission = await this.settings.get("dealCheck.commissionPercent");
      if (commission === undefined) return;

      const analysis = await this.analyzer.getAnalysis(ad);
      if (!analysis) return;

      const cost = await this.calculator.getCost(prices);
      return { answer: this.calculator.getAnswer(analysis.output, cost, commission), analysis };
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Deal check of ${ad.asin} failed`, { asin: ad.asin, error });
    }
  }

  private async logDone(ad: AmazonAdSelectDto, answer: DealCheckAnswer, { usage, sources }: DealCheckAnalysis) {
    try {
      await this.businessLogService.creatable.create({
        type: "deal_check_done",
        marketplace: "amazon",
        data: {
          asin: ad.asin,
          name: ad.name,
          ...answer,
          marketQuery: answer.marketQuery as unknown as Prisma.InputJsonObject,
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
  private async post(ad: AmazonAdSelectDto, alert: APIEmbed, channelId: number, result?: DealCheckResult) {
    const context = { asin: ad.asin };
    try {
      const embeds = [result ? this.embedBuilder.build(alert, result.answer, result.analysis.sources.offers) : alert];
      await this.discord.send(channelId, { embeds }, context);
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Posting the deal check of ${ad.asin} failed`, {
        ...context,
        channelId,
        error,
      });
    }
  }
}
