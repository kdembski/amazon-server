export interface CurrencyCreateDto {
  name: string;
  code: string;
  symbol: string;
}

export interface CurrencyUpdateDto {
  name?: string;
  code?: string;
  symbol?: string;
}
