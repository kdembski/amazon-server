export interface ScraperMetricValue {
  metric: string;
  outcome: string | null;
  value: number;
}

// group = scraper or country; hour = epoch seconds of the UTC hour start
export interface ScraperGroupHourSum extends ScraperMetricValue {
  group: string;
  hour: number;
}
