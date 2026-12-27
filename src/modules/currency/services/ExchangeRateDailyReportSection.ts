import { DiscordFormatter } from "@/shared/common/utils/DiscordFormatter";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { DailyReportSectionI } from "@/shared/common/interfaces/DailyReportSectionI";

export class ExchangeRateDailyReportSection implements DailyReportSectionI {
  private exchangeRateService;

  constructor(exchangeRateService = new CurrencyExchangeRateService()) {
    this.exchangeRateService = exchangeRateService;
  }

  async getField() {
    const rates = await this.exchangeRateService.getByTargetCode("PLN");

    return {
      name: "Exchange rates",
      value: rates
        .filter((rate) => rate.source.code !== "PLN")
        .map(({ source, target, value }) => `${source.code} -> ${target.code}: **${value.toFixed(2)}**`)
        .join(DiscordFormatter.spacing(4)),
    };
  }
}
