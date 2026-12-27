export interface ScrapedCounts {
  scraped: number;
  // without the countryOutlier.minPrices setting
  comparable?: number;
  minPrices?: number;
}
