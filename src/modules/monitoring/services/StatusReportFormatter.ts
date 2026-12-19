import { APIEmbedField } from "discord.js";
import { HourlyReportCounts } from "@/modules/monitoring/types/hourly-report-counts";
import { DiscordFormatter } from "@/shared/discord/DiscordFormatter";
import { NumberFormatter } from "@/shared/utils/NumberFormatter";

// The Discord embeds of the hourly and the daily status report
export class StatusReportFormatter {
  getHourlyEmbed(counts: HourlyReportCounts, server: { cpu: number; ram: number }) {
    const fields: APIEmbedField[] = [];

    fields.push({
      name: "Channels",
      value: [...counts.channels, ...counts.priceDropChannels]
        .map(({ name, count }) => `${name}: **${count}**`)
        .join(DiscordFormatter.spacing(4)),
    });

    fields.push({
      name: "Server",
      value: [`CPU: **${NumberFormatter.round(server.cpu, 1)}%**`, `RAM: **${server.ram}%**`].join(
        DiscordFormatter.spacing(4)
      ),
    });

    return {
      title: "Hourly status",
      description: this.getScrapedDescription(counts.scraped, counts.comparable, counts.minPrices),
      fields,
    };
  }

  getDailyEmbed(
    sectionFields: APIEmbedField[],
    scraped: number,
    comparable: number | undefined,
    minPrices: number | undefined,
    disk: { used: string; total: string; percentage: string } | undefined
  ) {
    const fields: APIEmbedField[] = [...sectionFields];

    if (disk) {
      fields.push({
        name: "Server",
        value: `Disk space: **${disk.used}**/**${disk.total}** *(${disk.percentage}%)*`,
      });
    }

    return {
      title: "Daily status",
      description: this.getScrapedDescription(scraped, comparable, minPrices),
      fields,
    };
  }

  private getScrapedDescription(scraped: number, comparable?: number, minPrices?: number) {
    const parts = [`Scraped: **${NumberFormatter.addSeparators(scraped)}**`];
    if (minPrices !== undefined) {
      parts.push(`${minPrices}+ prices: **${NumberFormatter.addSeparators(comparable ?? 0)}**`);
    }
    return parts.join(DiscordFormatter.spacing(4));
  }
}
