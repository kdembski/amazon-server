import { Currency } from "@prisma/client";
import { CurrencyApiService } from "@/modules/currency/services/CurrencyApiService";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { CurrencyService } from "@/modules/currency/services/CurrencyService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { CronService } from "@/shared/system/CronService";

const TARGET_CODE = "PLN";

export class CurrencyExchangeRateCronService extends CronService {
  protected readonly cronTime = "00 00 20 * * *";
  private exchangeRateService;
  private currencyService;
  private currencyApi;

  constructor(
    exchangeRateService = new CurrencyExchangeRateService(),
    currencyService = new CurrencyService(),
    currencyApi: Pick<CurrencyApiService, "latest"> = new CurrencyApiService(),
    logger = SystemLogService.getInstance()
  ) {
    super(logger);
    this.exchangeRateService = exchangeRateService;
    this.currencyService = currencyService;
    this.currencyApi = currencyApi;
  }

  async run(): Promise<void> {
    let sourceCodes: string[] = [];
    try {
      const currencies = await this.currencyService.getAll();
      const target = currencies.find((currency) => currency.code === TARGET_CODE);
      if (!target) return this.warnMissingCurrency(TARGET_CODE);

      const sources = currencies.filter((currency) => currency !== target);
      sourceCodes = sources.map((currency) => currency.code);
      const response = await this.currencyApi.latest({
        base_currency: TARGET_CODE,
        currencies: sourceCodes.join(","),
      });
      await this.storeRates(sources, target, response.data);
      await this.exchangeRateService.refreshPlnRates();
      this.logger.info(
        "CurrencyExchangeRateCronService",
        "Currency exchange rates updated",
        { target: TARGET_CODE, rates: response.data }
      );
    } catch (error) {
      this.logger.error(
        "CurrencyExchangeRateCronService",
        "Currency exchange rates update failed",
        { error, target: TARGET_CODE, sources: sourceCodes }
      );
    }
  }

  private storeRates(sources: Currency[], target: Currency, rates: Record<string, number>) {
    return Promise.all(
      sources.map((source) => {
        const rate = rates[source.code];
        if (!rate) return this.warnMissingRate(source.code);

        const ids = { sourceId: source.id, targetId: target.id };
        return this.exchangeRateService.upsertBySourceAndTarget(ids, { value: 1 / rate });
      })
    );
  }

  private warnMissingCurrency(code: string) {
    this.logger.warn(
      "CurrencyExchangeRateCronService",
      `Currency ${code} is missing, exchange rates were not updated`,
      { code }
    );
  }

  private warnMissingRate(code: string) {
    this.logger.warn(
      "CurrencyExchangeRateCronService",
      `Currency API returned no rate for ${code}, its exchange rate was not updated`,
      { code }
    );
  }
}
