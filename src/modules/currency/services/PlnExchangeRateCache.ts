import { CurrencyExchangeRateSelectDto } from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { TimedCache } from "@/shared/common/utils/TimedCache";

// The api process does not run CurrencyExchangeRateCronService, so it rereads the rates the worker stores.
const PLN_RATE_TTL_MS = 60 * 60 * 1000;

export class PlnExchangeRateCache {
  private static instance: PlnExchangeRateCache;
  rates = new TimedCache<CurrencyExchangeRateSelectDto[]>(PLN_RATE_TTL_MS);

  private constructor() {}

  public static getInstance(): PlnExchangeRateCache {
    if (!PlnExchangeRateCache.instance) {
      PlnExchangeRateCache.instance = new PlnExchangeRateCache();
    }

    return PlnExchangeRateCache.instance;
  }
}
