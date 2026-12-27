import { CurrencyExchangeRateRepository } from "@/modules/currency/repositories/CurrencyExchangeRateRepository";

export interface CurrencyExchangeRateCreateDto {
  value: number;
  sourceId: number;
  targetId: number;
}

export interface CurrencyExchangeRateUpdateDto {
  value: number;
}

export type CurrencyExchangeRateSelectDto =
  Awaited<ReturnType<CurrencyExchangeRateRepository["getByTargetCode"]>>[number];
