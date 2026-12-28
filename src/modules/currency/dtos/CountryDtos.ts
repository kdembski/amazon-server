export interface CountryCreateDto {
  name: string;
  code: string;
  currencyId: number;
}

export interface CountryUpdateDto {
  name?: string;
  code?: string;
  currencyId?: number;
}
