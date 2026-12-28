export interface CountryCodeSourceI {
  // ISO country codes by the country the scrapers put in their metrics
  getCountryCodes(): Promise<Record<string, string>>;
}
