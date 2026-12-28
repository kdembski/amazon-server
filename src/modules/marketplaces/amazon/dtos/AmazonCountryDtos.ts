export interface AmazonCountryCreateDto {
  countryId: number;
  tld: string;
  scraped: boolean;
  active: boolean;
}

export interface AmazonCountryUpdateDto {
  tld?: string;
  scraped?: boolean;
  active?: boolean;
}
