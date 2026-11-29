import { APIEmbed } from "discord.js";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonDealCheckCalculator } from "@/modules/marketplaces/amazon/services/AmazonDealCheckCalculator";
import { AmazonDealCheckEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckEmbedBuilder";
import {
  AMAZON_DEAL_CHECK_PROMPT,
  AMAZON_DEAL_CHECK_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-prompt";
import {
  DealCheckAnswer,
  DealCheckOutput,
  DealCheckPrice,
  DealCheckWaiter,
} from "@/modules/marketplaces/amazon/types/deal-check";
import { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { ClaudeCliRun, ClaudeCliService } from "@/shared/claude/ClaudeCliService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { ConcurrencyQueue } from "@/shared/utils/ConcurrencyQueue";

// One analysis at a time for all reporters; alerts of an ad already queued share its analysis.
export class AmazonDealCheckService {
  private static instance: AmazonDealCheckService;
  private waiters = new Map<string, DealCheckWaiter[]>();
  private claude;
  private discord;
  private businessLogService;
  private logger;
  private queue;
  private settings;
  private calculator;
  private embedBuilder;

  constructor(
    claude = new ClaudeCliService(),
    discord = new DiscordChannelService(),
    businessLogService = new BusinessLogService(),
    logger = SystemLogService.getInstance(),
    queue = new ConcurrencyQueue(1),
    settings = new SettingService(),
    calculator = new AmazonDealCheckCalculator(),
    embedBuilder = new AmazonDealCheckEmbedBuilder()
  ) {
    this.claude = claude;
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
    if (result) await this.logDone(ad, result.answer, result.usage);
    for (const { alert, channelId } of waiters) {
      await this.post(ad, alert, channelId, result?.answer);
    }
  }

  private async getAnswer(ad: AmazonAdSelectDto, prices: DealCheckPrice[]) {
    const context = { asin: ad.asin };
    try {
      const commission = await this.settings.get("dealCheck.commissionPercent");
      const shipping = await this.settings.get("dealCheck.shippingPln");
      if (commission === undefined || shipping === undefined) return;

      const { output, usage } = await this.claude.run(
        this.getPrompt(ad, prices),
        AMAZON_DEAL_CHECK_PROMPT,
        AMAZON_DEAL_CHECK_SCHEMA,
        ad.image || undefined
      );
      if (typeof output === "object" && output !== null && "sale" in output) {
        return { answer: this.calculator.getAnswer(output as DealCheckOutput, commission, shipping), usage };
      }

      this.logger.error("AmazonDealCheckService", `Deal check of ${ad.asin} returned no answer`, {
        ...context,
        answer: output,
      });
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Deal check of ${ad.asin} failed`, { ...context, error });
    }
  }

  private async logDone(ad: AmazonAdSelectDto, answer: DealCheckAnswer, usage: ClaudeCliRun["usage"]) {
    try {
      await this.businessLogService.creatable.create({
        type: "deal_check_done",
        marketplace: "amazon",
        data: { asin: ad.asin, name: ad.name, ...answer, usage },
      });
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Logging the deal check of ${ad.asin} failed`, {
        asin: ad.asin,
        error,
      });
    }
  }

  // Without an answer the rule still caught the listing, so the channel gets the alert alone.
  private async post(ad: AmazonAdSelectDto, alert: APIEmbed, channelId: number, answer?: DealCheckAnswer) {
    const context = { asin: ad.asin };
    try {
      const embeds = answer ? [alert, this.embedBuilder.build(answer)] : [alert];
      await this.discord.send(channelId, { embeds }, context);
    } catch (error) {
      this.logger.error("AmazonDealCheckService", `Posting the deal check of ${ad.asin} failed`, {
        ...context,
        channelId,
        error,
      });
    }
  }

  private getPrompt(ad: AmazonAdSelectDto, prices: DealCheckPrice[]) {
    const lines = prices.map(({ country, value, currency }) => `${country}: ${value} ${currency}`);
    return [
      `Tytuł: ${ad.name}`,
      `ASIN: ${ad.asin}`,
      `Kategoria: ${ad.category.name}`,
      "Ceny:",
      ...lines,
      "",
      "Oceń okazję według instrukcji.",
    ].join("\n");
  }
}
