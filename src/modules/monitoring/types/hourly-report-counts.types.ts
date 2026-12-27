import { ScrapedCounts } from "@/modules/monitoring/types/scraped-counts.types";

export interface HourlyReportCounts extends ScrapedCounts {
  channels: { name: string; count: number }[];
  priceDropChannels: { name: string; count: number }[];
}
