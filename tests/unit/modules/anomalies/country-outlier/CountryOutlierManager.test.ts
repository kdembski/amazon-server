import { describe, expect, it, vi } from "vitest";
import { Decimal } from "@prisma/client/runtime/client";
import { CountryOutlierManager } from "@/modules/anomalies/country-outlier/CountryOutlierManager";
import { CountryOutlierRuleMatcher } from "@/modules/anomalies/country-outlier/CountryOutlierRuleMatcher";
import { ListingPrice } from "@/modules/anomalies/types/listing-price.types";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import {
  buildCurrency,
  buildListingPrice,
  buildRate,
} from "../../../../support/factories";
import { fakeSettingService, fakeSystemLogService } from "../../../../support/fakes";

const fakeReporter = (reported?: number) => ({
  report: vi.fn().mockResolvedValue(undefined),
  checkDeal: vi.fn().mockResolvedValue(undefined),
  getReportedPrice: vi
    .fn()
    .mockResolvedValue(reported === undefined ? undefined : new Decimal(reported)),
  setReportedPrice: vi.fn().mockResolvedValue(undefined),
});

type Rule = { channelId: number; dealCheck: boolean };
const rule = (channelId: number, dealCheck = false): Rule => ({ channelId, dealCheck });

const setup = (
  rules: Rule[] = [rule(1), rule(4)],
  reported?: number,
  // null: no minPrices setting
  minPrices: number | null = 3,
  // null: no dropSinceSentPercent setting
  dropSinceSentPercent: number | null = 10
) => {
  const reporter = fakeReporter(reported);
  const getPlnRates = vi.fn().mockResolvedValue([]);
  const getMatches = vi.fn(async (_prices: ListingPrice[], _history: ListingPrice[]) => rules);
  const manager = new CountryOutlierManager(
    reporter,
    { getPlnRates } as unknown as CurrencyExchangeRateService,
    { getMatches } as unknown as CountryOutlierRuleMatcher,
    fakeSystemLogService().service,
    fakeSettingService({
      "countryOutlier.minPrices": minPrices ?? undefined,
      "countryOutlier.dropSinceSentPercent": dropSinceSentPercent ?? undefined,
    }).service
  );
  return {
    manager,
    reporter,
    getPlnRates,
    getMatches,
    listing: { id: 1 },
  };
};

const fourCountries = () => [
  [buildListingPrice()],
  [buildListingPrice()],
  [buildListingPrice()],
  [buildListingPrice()],
];

const history = (...values: number[]) =>
  values.map((value) => buildListingPrice({ value }));

describe("CountryOutlierManager", () => {
  it("ignores listings with fewer than 3 countries", async () => {
    const { manager, getPlnRates, getMatches, listing } = setup();

    await manager.check(listing, [
      [buildListingPrice(), buildListingPrice()],
      [buildListingPrice()],
    ]);

    expect(getPlnRates).not.toHaveBeenCalled();
    expect(getMatches).not.toHaveBeenCalled();
  });

  it("reads the minimum number of countries from the settings", async () => {
    const { manager, getMatches, listing } = setup(undefined, undefined, 5);

    await manager.check(listing, fourCountries());

    expect(getMatches).not.toHaveBeenCalled();
  });

  it("does nothing without the minPrices setting", async () => {
    const { manager, getPlnRates, listing } = setup(undefined, undefined, null);

    await manager.check(listing, fourCountries());

    expect(getPlnRates).not.toHaveBeenCalled();
  });

  it("ignores countries missing from the scrape", async () => {
    const { manager, getMatches, listing } = setup();

    await manager.check(listing, [
      ...fourCountries().slice(2),
      [buildListingPrice({ scraped: false })],
    ]);

    expect(getMatches).not.toHaveBeenCalled();
  });

  it("matches rules on the newest prices converted to PLN and sorted ascending", async () => {
    const { manager, getPlnRates, getMatches, listing } = setup();
    const eur = buildCurrency({ code: "EUR" });
    const pln = buildCurrency({ code: "PLN" });
    getPlnRates.mockResolvedValue([
      buildRate({ source: eur, target: pln, value: 4.5 }),
    ]);

    const eurPrice = buildListingPrice({
      value: 10,
      country: { currencyId: eur.id, currencyCode: "EUR" },
    });
    const plnPrice = buildListingPrice({
      value: 30,
      country: { currencyId: pln.id },
    });
    const otherPln = buildListingPrice({
      value: 100,
      country: { currencyId: pln.id },
    });

    await manager.check(listing, [
      [otherPln, buildListingPrice({ value: 1 })],
      [eurPrice],
      [plnPrice],
      [buildListingPrice({ value: 200, country: { currencyId: pln.id } })],
    ]);

    expect(getPlnRates).toHaveBeenCalled();
    const [matched] = getMatches.mock.calls[0];
    expect(matched.map((p) => p.value.toNumber())).toEqual([30, 45, 100, 200]);
    expect(matched[0]).toBe(plnPrice);
    expect(matched[1]).toMatchObject({
      createdAt: eurPrice.createdAt,
      country: eurPrice.country,
    });
  });

  it("warns about a currency without a PLN rate at most once an hour", async () => {
    vi.useFakeTimers();
    const { listing } = setup();
    const logger = fakeSystemLogService();
    const withLogger = new CountryOutlierManager(
      fakeReporter(),
      { getPlnRates: vi.fn().mockResolvedValue([]) } as unknown as CurrencyExchangeRateService,
      { getMatches: vi.fn().mockResolvedValue([]) } as unknown as CountryOutlierRuleMatcher,
      logger.service,
      fakeSettingService().service
    );
    const sek = [[buildListingPrice({ country: { currencyId: 4, currencyCode: "SEK", code: "se" } })]];

    await withLogger.check(listing, [...fourCountries(), ...sek]);
    vi.advanceTimersByTime(60 * 60 * 1000 - 1);
    await withLogger.check(listing, [...fourCountries(), ...sek]);
    vi.advanceTimersByTime(1);
    await withLogger.check(listing, fourCountries());
    vi.useRealTimers();

    expect(logger.warn.mock.calls).toEqual([
      [
        "CountryOutlierManager",
        "No PLN exchange rate for PLN, compared without conversion",
        { currencyId: 1, currencyCode: "PLN", country: "pl" },
      ],
      [
        "CountryOutlierManager",
        "No PLN exchange rate for SEK, compared without conversion",
        { currencyId: 4, currencyCode: "SEK", country: "se" },
      ],
      [
        "CountryOutlierManager",
        "No PLN exchange rate for PLN, compared without conversion",
        { currencyId: 1, currencyCode: "PLN", country: "pl" },
      ],
    ]);
  });

  it("does not modify the given prices", async () => {
    const { manager, getPlnRates, listing } = setup();
    const eur = buildCurrency({ code: "EUR" });
    getPlnRates.mockResolvedValue([buildRate({ source: eur, value: 4.5 })]);
    const eurPrice = buildListingPrice({
      value: 10,
      country: { currencyId: eur.id, currencyCode: "EUR" },
    });
    const countryPrices = [
      [buildListingPrice({ value: 100 })],
      [eurPrice],
      [buildListingPrice({ value: 30 })],
      [buildListingPrice({ value: 200 })],
    ];
    const order = countryPrices.map(([price]) => price);

    await manager.check(listing, countryPrices);

    expect(eurPrice.value.toNumber()).toBe(10);
    expect(countryPrices.map(([price]) => price)).toEqual(order);
  });

  it("reports every channel matched by the rule matcher and stores the price once", async () => {
    const { manager, reporter, getMatches, listing } = setup([rule(2), rule(5)]);

    await manager.check(listing, fourCountries());

    const [matched] = getMatches.mock.calls[0];
    expect(reporter.report.mock.calls).toEqual([
      [listing, matched, 2, undefined],
      [listing, matched, 5, undefined],
    ]);
    expect(reporter.setReportedPrice).toHaveBeenCalledTimes(1);
  });

  it("reports a channel matched by rules of two groups once", async () => {
    const { manager, reporter, listing } = setup([rule(2), rule(2)]);

    await manager.check(listing, fourCountries());

    expect(reporter.report).toHaveBeenCalledTimes(1);
  });

  it("reports nothing when no rule matches", async () => {
    const { manager, reporter, listing } = setup([]);

    await manager.check(listing, fourCountries());

    expect(reporter.report).not.toHaveBeenCalled();
    expect(reporter.getReportedPrice).not.toHaveBeenCalled();
  });

  it("reports a listing never reported before even when its cheapest price did not change", async () => {
    const { manager, reporter, listing } = setup([rule(1)]);
    const cheapest = history(100, 100);

    await manager.check(listing, [history(300), cheapest, history(400), history(500)]);

    expect(reporter.getReportedPrice).toHaveBeenCalledWith(listing, cheapest[0]);
    expect(reporter.report).toHaveBeenCalledTimes(1);
    expect(reporter.setReportedPrice).toHaveBeenCalledWith(listing, cheapest[0]);
  });

  it.each([
    ["did not change", [100, 100], 100],
    ["is less than 10% below the reported price", [90.01, 100], 100],
    ["rose", [105, 100], 100],
    ["dropped by 10% since the previous price back to the reported price", [100, 111.12], 100],
    ["dropped by 10% since the previous price above the reported price", [90, 100], 80],
  ])("skips a reported listing whose cheapest price %s", async (_, cheapest, reported) => {
    const { manager, reporter, listing } = setup([rule(1)], reported);

    await manager.check(listing, [history(300, 200), history(...cheapest), history(400), history(500)]);

    expect(reporter.report).not.toHaveBeenCalled();
    expect(reporter.setReportedPrice).not.toHaveBeenCalled();
  });

  it.each([
    ["is 10% below the reported price without a drop since the previous one", [90, 91], 100],
    ["is 10% below the reported price after a rise", [90, 150], 100],
  ])("reports a reported listing again when its cheapest price %s", async (_, cheapest, reported) => {
    const { manager, reporter, listing } = setup([rule(1)], reported);

    await manager.check(listing, [history(300, 300), history(...cheapest), history(400, 400), history(500, 500)]);

    expect(reporter.report).toHaveBeenCalledTimes(1);
    expect(reporter.setReportedPrice).toHaveBeenCalledTimes(1);
  });

  it("skips a reported listing without the dropSinceSentPercent setting", async () => {
    const { manager, reporter, listing } = setup([rule(1)], 100, 3, null);

    await manager.check(listing, [history(300), history(10), history(400), history(500)]);

    expect(reporter.report).not.toHaveBeenCalled();
  });

  it("compares the raw price of the cheapest country with the reported one", async () => {
    const eur = buildCurrency({ code: "EUR" });
    const eurPrice = (value: number) => {
      return [buildListingPrice({ value, country: { currencyId: eur.id, currencyCode: "EUR" } })];
    };
    const run = async (value: number) => {
      const { manager, reporter, getPlnRates, listing } = setup([rule(1)], 20);
      getPlnRates.mockResolvedValue([buildRate({ source: eur, value: 4.5 })]);
      await manager.check(listing, [history(300), eurPrice(value), history(400), history(500)]);
      return reporter.report.mock.calls.length;
    };

    expect(await run(18)).toBe(1);
    expect(await run(18.01)).toBe(0);
  });

  it("passes the history of the cheapest country to the rule matcher", async () => {
    const { manager, getMatches, listing } = setup();
    const cheapest = history(10, 20);

    await manager.check(listing, [history(300), cheapest, history(400), history(500)]);

    expect(getMatches.mock.calls[0][1]).toBe(cheapest);
  });

  it("reports an unchanged price again with dropSinceSentPercent 0", async () => {
    const { manager, reporter, listing } = setup([rule(1)], 100, 3, 0);

    await manager.check(listing, [history(300), history(100), history(400), history(500)]);

    expect(reporter.report).toHaveBeenCalledTimes(1);
  });

  it("keeps the reported price when the report fails", async () => {
    const { manager, reporter, listing } = setup([rule(1)]);
    reporter.report.mockRejectedValue(new Error("db down"));

    await expect(manager.check(listing, fourCountries())).rejects.toThrow("db down");
    expect(reporter.setReportedPrice).not.toHaveBeenCalled();
  });

  it("does not report when the cheapest country's newest price is above its lowest older price", async () => {
    const { manager, reporter, listing } = setup([rule(1)]);

    await manager.check(listing, [history(300), history(60, 50), history(400), history(500)]);

    expect(reporter.getReportedPrice).not.toHaveBeenCalled();
    expect(reporter.report).not.toHaveBeenCalled();
    expect(reporter.setReportedPrice).not.toHaveBeenCalled();
  });

  it("reports when the cheapest country's newest price equals its lowest older price", async () => {
    const { manager, reporter, listing } = setup([rule(1)]);

    await manager.check(listing, [history(300), history(50, 50), history(400), history(500)]);

    expect(reporter.report.mock.calls[0][3]).toBe(0);
  });

  it("passes the change of the cheapest price since its lowest older price in percent", async () => {
    const { manager, reporter, listing } = setup([rule(1)], 100);

    await manager.check(listing, [
      history(300, 300),
      history(60, 75),
      history(400, 400),
      history(500, 500),
    ]);

    expect(reporter.report.mock.calls[0][3]).toBe(-20);
  });

  it("passes no change for a cheapest price without a previous one", async () => {
    const { manager, reporter, listing } = setup([rule(1)], 100);

    await manager.check(listing, [history(300, 300), history(60), history(400), history(500)]);

    expect(reporter.report.mock.calls[0][3]).toBeUndefined();
  });

  it("picks the cheapest country after converting to PLN", async () => {
    const { manager, reporter, getPlnRates, listing } = setup([rule(1)], 30);
    const eur = buildCurrency({ code: "EUR" });
    getPlnRates.mockResolvedValue([buildRate({ source: eur, value: 4.5 })]);
    const eurHistory = [8, 10].map((value) =>
      buildListingPrice({
        value,
        country: { currencyId: eur.id, currencyCode: "EUR" },
      })
    );

    await manager.check(listing, [
      history(30, 30),
      eurHistory,
      history(100, 100),
      history(200, 200),
    ]);

    expect(reporter.report).not.toHaveBeenCalled();
  });

  describe("with dealCheck rules", () => {
    const countries = (...cheapest: number[]) => [history(300), history(...cheapest), history(400), history(500)];

    it("deal-checks a dealCheck channel instead of the plain alert", async () => {
      const { manager, reporter, getMatches, listing } = setup([rule(10, true), rule(4)], 100);

      await manager.check(listing, countries(50, 100));

      const [matched] = getMatches.mock.calls[0];
      expect(reporter.checkDeal.mock.calls).toEqual([[listing, matched, 10, -50]]);
      expect(reporter.report.mock.calls.map((call) => call[2])).toEqual([4]);
      expect(reporter.setReportedPrice).toHaveBeenCalledTimes(1);
    });

    it("takes the mode of the earlier group for a channel of two groups", async () => {
      const first = setup([rule(5, true), rule(5)]);
      const reversed = setup([rule(5), rule(5, true)]);

      await first.manager.check(first.listing, countries(50));
      await reversed.manager.check(reversed.listing, countries(50));

      expect([first.reporter.checkDeal.mock.calls.length, first.reporter.report.mock.calls.length]).toEqual([1, 0]);
      expect([reversed.reporter.checkDeal.mock.calls.length, reversed.reporter.report.mock.calls.length]).toEqual([0, 1]);
    });
  });
});
