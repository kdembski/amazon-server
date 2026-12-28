import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { APIEmbedField } from "discord.js";
import { DiscordMessage } from "@/shared/discord/types/discord-message.types";
import { SystemService } from "@/modules/monitoring/services/SystemService";
import { HourlyReportCounts } from "@/modules/monitoring/types/hourly-report-counts.types";
import { ScrapedCounts } from "@/modules/monitoring/types/scraped-counts.types";
import { StatusReportBuilder } from "@/modules/monitoring/builders/StatusReportBuilder";

export class StatusReportService {
  private channelService;
  private systemService;
  private settingService;
  private reportBuilder;

  constructor(
    channelService = new DiscordChannelService(),
    systemService = SystemService.getInstance(),
    settingService = new SettingService(),
    reportBuilder = new StatusReportBuilder()
  ) {
    this.channelService = channelService;
    this.systemService = systemService;
    this.settingService = settingService;
    this.reportBuilder = reportBuilder;
  }

  private async send(options: DiscordMessage) {
    const channelId = await this.settingService.get("reports.channelId");
    await this.channelService.send(channelId, options);
  }

  async sendHourly(counts: HourlyReportCounts) {
    const cpu = this.systemService.getCpuUsage();
    const ram = await this.systemService.getMemoryUsage();

    return this.send({ embeds: [this.reportBuilder.getHourlyEmbed(counts, { cpu, ram })] });
  }

  async sendDaily(sectionFields: APIEmbedField[], counts: ScrapedCounts) {
    const disk = await this.systemService.getDiskSpace();

    return this.send({ embeds: [this.reportBuilder.getDailyEmbed(sectionFields, counts, disk)] });
  }
}
