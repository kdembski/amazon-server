import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { SettingService } from "@/modules/settings/services/SettingService";
import { APIEmbedField } from "discord.js";
import { DiscordMessage } from "@/shared/discord/types/discord-message.types";
import { SystemService } from "@/modules/monitoring/services/SystemService";
import { HourlyReportCounts } from "@/modules/monitoring/types/hourly-report-counts.types";
import { ScrapedCounts } from "@/modules/monitoring/types/scraped-counts.types";
import { StatusReportFormatter } from "@/modules/monitoring/services/StatusReportFormatter";

export class DiscordLogService {
  private channelService;
  private systemService;
  private settingService;
  private formatter;

  constructor(
    channelService = new DiscordChannelService(),
    systemService = SystemService.getInstance(),
    settingService = new SettingService(),
    formatter = new StatusReportFormatter()
  ) {
    this.channelService = channelService;
    this.systemService = systemService;
    this.settingService = settingService;
    this.formatter = formatter;
  }

  private async send(options: DiscordMessage) {
    const channelId = await this.settingService.get("reports.channelId");
    await this.channelService.send(channelId, options);
  }

  async sendHourly(counts: HourlyReportCounts) {
    const cpu = this.systemService.getCpuUsage();
    const ram = await this.systemService.getMemoryUsage();

    return this.send({ embeds: [this.formatter.getHourlyEmbed(counts, { cpu, ram })] });
  }

  async sendDaily(sectionFields: APIEmbedField[], counts: ScrapedCounts) {
    const disk = await this.systemService.getDiskSpace();

    return this.send({ embeds: [this.formatter.getDailyEmbed(sectionFields, counts, disk)] });
  }
}
