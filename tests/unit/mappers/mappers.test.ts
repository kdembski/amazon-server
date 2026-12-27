import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScraperMetricCreateMapper } from "@/modules/monitoring/mappers/ScraperMetricCreateMapper";
import { BusinessLogCreateMapper } from "@/modules/monitoring/mappers/BusinessLogCreateMapper";
import { AmazonAdCategoryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryCreateMapper";
import { AmazonAdCategoryUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryUpdateMapper";
import { AmazonExclusionRuleBatchMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleBatchMapper";
import { AmazonExclusionRuleCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleCreateMapper";
import { AmazonExclusionRuleUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonExclusionRuleUpdateMapper";
import { AmazonAdCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCreateMapper";
import { AmazonAdUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdUpdateMapper";
import { AmazonAdPriceCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdPriceCreateMapper";
import { AmazonAdMissingCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdMissingCreateMapper";
import { AmazonAdListingPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdListingPriceMapper";
import { AmazonAdRecentPriceMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdRecentPriceMapper";
import { AmazonAdPriceSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdPriceDtos";
import { AmazonCountryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryCreateMapper";
import { AmazonCountryUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryUpdateMapper";
import { AmazonCountryRouteCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteCreateMapper";
import { AmazonCountryRouteUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteUpdateMapper";
import { CountryCreateMapper } from "@/modules/currency/mappers/CountryCreateMapper";
import { CountryUpdateMapper } from "@/modules/currency/mappers/CountryUpdateMapper";
import { CurrencyCreateMapper } from "@/modules/currency/mappers/CurrencyCreateMapper";
import { CurrencyUpdateMapper } from "@/modules/currency/mappers/CurrencyUpdateMapper";
import { CurrencyExchangeRateCreateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateCreateMapper";
import { CurrencyExchangeRateUpdateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateUpdateMapper";
import { SystemLogCreateMapper } from "@/shared/logging/mappers/SystemLogCreateMapper";
import { DiscordChannelCreateMapper } from "@/modules/settings/mappers/DiscordChannelCreateMapper";
import { DiscordChannelUpdateMapper } from "@/modules/settings/mappers/DiscordChannelUpdateMapper";
import { SettingUpsertMapper } from "@/modules/settings/mappers/SettingUpsertMapper";
import {
  buildAd,
  buildCurrency,
  buildPrice,
  buildPriceCountry,
} from "../../support/factories";

const NOW = new Date("2026-03-04T05:06:07.000Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("create mappers", () => {
  it.each([
    {
      name: "DiscordChannelCreateMapper",
      map: (dto: any) => new DiscordChannelCreateMapper().toCreateInput(dto),
      dto: { name: "outlier-90", token: "1/abc" },
      expected: { name: "outlier-90", token: "1/abc", createdAt: NOW, updatedAt: NOW },
    },
    {
      name: "SettingUpsertMapper",
      map: (dto: any) => new SettingUpsertMapper().toCreateInput(dto.key, dto.value),
      dto: { key: "countryOutlier.dropSinceSentPercent", value: 40 },
      expected: { key: "countryOutlier.dropSinceSentPercent", value: 40, createdAt: NOW, updatedAt: NOW },
    },
    {
      name: "BusinessLogCreateMapper",
      map: (dto: any) => new BusinessLogCreateMapper().toCreateInput(dto),
      dto: { type: "ad_scraped", marketplace: "amazon", data: { asin: "B0X" } },
      expected: {
        type: "ad_scraped",
        marketplace: "amazon",
        data: { asin: "B0X" },
        createdAt: NOW,
      },
    },
    {
      name: "AmazonAdCategoryCreateMapper",
      map: (dto: any) => new AmazonAdCategoryCreateMapper().toCreateInput(dto),
      dto: { name: "tools" },
      expected: { name: "tools", createdAt: NOW, updatedAt: NOW },
    },
    {
      name: "AmazonExclusionRuleCreateMapper",
      map: (dto: any) => new AmazonExclusionRuleCreateMapper().toCreateInput(dto),
      dto: { value: " sony " },
      expected: { value: "sony", categoryId: null, inverted: false, createdAt: NOW },
    },
    {
      name: "AmazonExclusionRuleCreateMapper (inverted)",
      map: (dto: any) => new AmazonExclusionRuleCreateMapper().toCreateInput(dto),
      dto: { value: "sony", categoryId: 2, inverted: true },
      expected: { value: "sony", categoryId: 2, inverted: true, createdAt: NOW },
    },
    {
      name: "AmazonAdCreateMapper",
      map: (dto: any) => new AmazonAdCreateMapper().toCreateInput(dto),
      dto: { asin: "A1", name: "Drill", image: "img", categoryName: "tools" },
      expected: {
        asin: "A1",
        name: "Drill",
        excluded: null,
        image: "img",
        createdAt: NOW,
        updatedAt: NOW,
        category: {
          connectOrCreate: {
            where: { name: "tools" },
            create: { name: "tools", createdAt: NOW, updatedAt: NOW },
          },
        },
      },
    },
    {
      name: "AmazonAdCreateMapper.toCreateManyInput",
      map: (dto: any) => new AmazonAdCreateMapper().toCreateManyInput(dto, 7),
      dto: { asin: "A1", name: "Drill", image: "img", categoryName: "tools" },
      expected: {
        asin: "A1",
        name: "Drill",
        image: "img",
        excluded: null,
        categoryId: 7,
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "AmazonAdPriceCreateMapper",
      map: (dto: any) => new AmazonAdPriceCreateMapper().toCreateInput(dto),
      dto: { value: 9.99, adId: 3, countryId: 4, shippedByAmazon: true },
      expected: {
        value: 9.99,
        shippedByAmazon: true,
        country: { connect: { countryId: 4 } },
        ad: { connect: { id: 3 } },
        createdAt: NOW,
        lastSeenAt: NOW,
      },
    },
    {
      name: "AmazonAdMissingCreateMapper",
      map: (dto: any) => new AmazonAdMissingCreateMapper().toCreateManyInput(dto.adId, dto.routeId),
      dto: { adId: 3, routeId: 4 },
      expected: { adId: 3, routeId: 4, createdAt: NOW },
    },
    {
      name: "AmazonCountryCreateMapper",
      map: (dto: any) => new AmazonCountryCreateMapper().toCreateInput(dto),
      dto: { countryId: 2, tld: "com.be", scraped: true, active: true },
      expected: {
        countryId: 2,
        tld: "com.be",
        scraped: true,
        active: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "AmazonCountryRouteCreateMapper",
      map: (dto: any) => new AmazonCountryRouteCreateMapper().toCreateInput(dto),
      dto: { countryId: 2, priority: 3, proxyType: "direct", pdpSource: "aod", maxAttempts: 6 },
      expected: {
        countryId: 2,
        priority: 3,
        proxyType: "direct",
        pdpSource: "aod",
        maxAttempts: 6,
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "CountryCreateMapper",
      map: (dto: any) => new CountryCreateMapper().toCreateInput(dto),
      dto: { name: "Germany", code: "de", currencyId: 2 },
      expected: {
        name: "Germany",
        code: "de",
        currency: { connect: { id: 2 } },
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "CurrencyCreateMapper",
      map: (dto: any) => new CurrencyCreateMapper().toCreateInput(dto),
      dto: { name: "Euro", code: "EUR", symbol: "€" },
      expected: {
        name: "Euro",
        code: "EUR",
        symbol: "€",
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "CurrencyExchangeRateCreateMapper",
      map: (dto: any) =>
        new CurrencyExchangeRateCreateMapper().toCreateInput(dto),
      dto: { value: 4.3, sourceId: 1, targetId: 2 },
      expected: {
        value: 4.3,
        source: { connect: { id: 1 } },
        target: { connect: { id: 2 } },
        createdAt: NOW,
        updatedAt: NOW,
      },
    },
    {
      name: "SystemLogCreateMapper",
      map: (dto: any) => new SystemLogCreateMapper().toCreateInput(dto),
      dto: {
        level: "error",
        source: "x".repeat(70),
        message: "boom",
        context: { asin: "B0X" },
      },
      expected: {
        level: "error",
        source: "x".repeat(63),
        message: "boom",
        context: { asin: "B0X" },
        createdAt: NOW,
      },
    },
    {
      name: "SystemLogCreateMapper without context",
      map: (dto: any) => new SystemLogCreateMapper().toCreateInput(dto),
      dto: { level: "info", source: "http", message: "POST /x" },
      expected: {
        level: "info",
        source: "http",
        message: "POST /x",
        context: undefined,
        createdAt: NOW,
      },
    },
  ])("$name maps dto to create input", ({ map, dto, expected }) => {
    expect(map(dto)).toStrictEqual(expected);
  });
});

describe("update mappers", () => {
  it.each([
    {
      name: "DiscordChannelUpdateMapper",
      map: (dto: any) => new DiscordChannelUpdateMapper().toUpdateInput(dto),
      dto: { name: "outlier-90" },
      expected: { name: "outlier-90", token: undefined, updatedAt: NOW },
    },
    {
      name: "SettingUpsertMapper",
      map: (dto: any) => new SettingUpsertMapper().toUpdateInput(dto),
      dto: [[{ channelId: 1, belowMedianPercent: 50 }]],
      expected: { value: [[{ channelId: 1, belowMedianPercent: 50 }]], updatedAt: NOW },
    },
    {
      name: "AmazonAdCategoryUpdateMapper",
      map: (dto: any) => new AmazonAdCategoryUpdateMapper().toUpdateInput(dto),
      dto: { name: "tools" },
      expected: { name: "tools", updatedAt: NOW },
    },
    {
      name: "AmazonExclusionRuleUpdateMapper (clears the category)",
      map: (dto: any) => new AmazonExclusionRuleUpdateMapper().toUpdateInput(dto),
      dto: { categoryId: null },
      expected: { value: undefined, categoryId: null, inverted: undefined },
    },
    {
      name: "AmazonExclusionRuleUpdateMapper (keeps the category)",
      map: (dto: any) => new AmazonExclusionRuleUpdateMapper().toUpdateInput(dto),
      dto: { value: "bose" },
      expected: { value: "bose", categoryId: undefined, inverted: undefined },
    },
    {
      name: "AmazonExclusionRuleUpdateMapper (inverts the rule)",
      map: (dto: any) => new AmazonExclusionRuleUpdateMapper().toUpdateInput(dto),
      dto: { categoryId: 2, inverted: true },
      expected: { value: undefined, categoryId: 2, inverted: true },
    },
    {
      name: "AmazonAdUpdateMapper",
      map: (dto: any) => new AmazonAdUpdateMapper().toUpdateInput(dto),
      dto: { categoryId: 1, name: "Drill", image: "img", prices: [] },
      expected: { name: "Drill", image: "img", updatedAt: NOW },
    },
    {
      name: "AmazonCountryUpdateMapper",
      map: (dto: any) => new AmazonCountryUpdateMapper().toUpdateInput(dto),
      dto: { tld: "com.be", scraped: false, active: false },
      expected: { tld: "com.be", scraped: false, active: false, updatedAt: NOW },
    },
    {
      name: "AmazonCountryRouteUpdateMapper",
      map: (dto: any) => new AmazonCountryRouteUpdateMapper().toUpdateInput(dto),
      dto: { priority: 1, proxyType: "datacenter", pdpSource: "twister", maxAttempts: 8 },
      expected: { priority: 1, proxyType: "datacenter", pdpSource: "twister", maxAttempts: 8, updatedAt: NOW },
    },
    {
      name: "CountryUpdateMapper",
      map: (dto: any) => new CountryUpdateMapper().toUpdateInput(dto),
      dto: { name: "Germany", code: "de", currencyId: 2 },
      expected: {
        name: "Germany",
        code: "de",
        currency: { connect: { id: 2 } },
        updatedAt: NOW,
      },
    },
    {
      name: "CurrencyUpdateMapper",
      map: (dto: any) => new CurrencyUpdateMapper().toUpdateInput(dto),
      dto: { name: "Euro", code: "EUR", symbol: "€" },
      expected: { name: "Euro", code: "EUR", symbol: "€", updatedAt: NOW },
    },
    {
      name: "CurrencyExchangeRateUpdateMapper",
      map: (dto: any) =>
        new CurrencyExchangeRateUpdateMapper().toUpdateInput(dto),
      dto: { value: 4.3 },
      expected: { value: 4.3, updatedAt: NOW },
    },
  ])("$name maps dto to update input", ({ map, dto, expected }) => {
    expect(map(dto)).toStrictEqual(expected);
  });
});

describe("AmazonAdPriceCreateMapper shippedByAmazon", () => {
  const cases: [object, boolean][] = [
    [{ shippedByAmazon: true }, true],
    [{ shippedByAmazon: false }, false],
    [{}, false],
    [{ shippedByAmazon: "true" }, false],
    [{ shippedByAmazon: 1 }, false],
  ];

  it.each(cases)("toCreateManyInput maps %o to %s", (extra, expected) => {
    const input = new AmazonAdPriceCreateMapper().toCreateManyInput({
      value: 5,
      adId: 1,
      countryId: 2,
      ...extra,
    } as any);

    expect(input).toStrictEqual({
      value: 5,
      adId: 1,
      countryId: 2,
      shippedByAmazon: expected,
      createdAt: NOW,
      lastSeenAt: NOW,
    });
  });

  it.each(cases)("toCreateInput maps %o to %s", (extra, expected) => {
    const input = new AmazonAdPriceCreateMapper().toCreateInput({
      value: 5,
      adId: 1,
      countryId: 2,
      ...extra,
    } as any);

    expect(input).toMatchObject({ shippedByAmazon: expected });
    expect(input).not.toHaveProperty("updatedAt");
  });
});

describe("AmazonAdPriceCreateMapper createdAt", () => {
  it("truncates createdAt to the 10 ms the TIMESTAMP(2) column stores", () => {
    vi.setSystemTime(new Date("2026-03-04T05:06:07.129Z"));
    const mapper = new AmazonAdPriceCreateMapper();
    const dto = { value: 5, adId: 1, countryId: 2 };
    const expected = new Date("2026-03-04T05:06:07.120Z");

    expect(mapper.toCreateInput(dto).createdAt).toEqual(expected);
    expect(mapper.toCreateManyInput(dto).createdAt).toEqual(expected);
  });
});

// A row of AmazonAdPriceRepository.getComparisonByAd; MySQL returns `active` as 0/1
const toRecentPriceRow = ({
  country: { tld, active, country },
  ...price
}: AmazonAdPriceSelectDto) => {
  return {
    ...price,
    tld,
    active: Number(active),
    shippedByAmazon: Number(price.shippedByAmazon),
    countryName: country.name,
    countryCode: country.code,
    currencyId: country.currencyId,
    currencyName: country.currency.name,
    currencyCode: country.currency.code,
    currencySymbol: country.currency.symbol,
    currencyCreatedAt: country.currency.createdAt,
    currencyUpdatedAt: country.currency.updatedAt,
  };
};

describe("AmazonAdRecentPriceMapper", () => {
  it("maps the joined rows to prices grouped by country in row order", () => {
    const pl = buildPriceCountry({ id: 1 });
    const de = buildPriceCountry({ id: 2, active: false });
    const pl1 = buildPrice({ country: pl });
    const de1 = buildPrice({ country: de, shippedByAmazon: false });
    const pl2 = buildPrice({ country: pl });

    const groups = new AmazonAdRecentPriceMapper().toCountryGroups(
      [pl1, de1, pl2].map(toRecentPriceRow)
    );

    expect(groups).toEqual([[pl1, pl2], [de1]]);
    expect(groups[0][0]).not.toHaveProperty("updatedAt");
  });

  it("returns no groups without rows", () => {
    expect(new AmazonAdRecentPriceMapper().toCountryGroups([])).toEqual([]);
  });
});

describe("AmazonAdListingPriceMapper", () => {
  const mapper = new AmazonAdListingPriceMapper();

  it("marks only shippedByAmazon prices of scraped countries as reportable", () => {
    const pl = buildPriceCountry({ id: 1 });
    const de = buildPriceCountry({ id: 2 });
    const se = buildPriceCountry({ id: 3 });
    const countryPrices = mapper.map(
      "B0X",
      [
        [
          buildPrice({ country: pl, shippedByAmazon: true }),
          buildPrice({ country: pl, shippedByAmazon: false }),
        ],
        [buildPrice({ country: de, shippedByAmazon: false })],
        [buildPrice({ country: se, shippedByAmazon: true })],
      ],
      [1, 2]
    );

    expect(
      countryPrices.map((prices) => prices.map((price) => price.reportable))
    ).toEqual([[true, false], [false], [false]]);
    expect(
      countryPrices.map((prices) => prices.map((price) => price.scraped))
    ).toEqual([[true, true], [true], [false]]);
  });

  it("copies value, createdAt, country id and fields and currency code and builds the url from the tld", () => {
    const eur = buildCurrency({ code: "EUR" });
    const price = buildPrice({
      value: 12.5,
      createdAt: new Date("2026-02-03T04:05:06.000Z"),
      country: buildPriceCountry({
        name: "Germany",
        code: "de",
        tld: "de",
        active: false,
        currencyId: eur.id,
        currency: eur,
      }),
    });

    const countryPrices = mapper.map("B0X", [[price]], [price.countryId]);

    expect(countryPrices).toStrictEqual([
      [
        {
          value: price.value,
          createdAt: new Date("2026-02-03T04:05:06.000Z"),
          scraped: true,
          reportable: true,
          url: "https://www.amazon.de/dp/B0X",
          country: {
            id: price.country.country.id,
            name: "Germany",
            code: "de",
            active: false,
            currencyId: eur.id,
            currencyCode: "EUR",
          },
        },
      ],
    ]);
  });
});

describe("ScraperMetricCreateMapper", () => {
  it("maps every metric to a row and fills missing labels with null", () => {
    const rows = new ScraperMetricCreateMapper().toCreateInputs("amazon-pdp", {
      site: "amazon",
      type: "pdp",
      periodStart: "2026-10-18T10:00:00.000Z",
      metrics: [
        { metric: "requests", country: "de", outcome: "ok", value: 120 },
        { metric: "bytes_in", value: 1843200 },
      ],
    });

    const base = {
      scraper: "amazon-pdp",
      site: "amazon",
      type: "pdp",
      periodStart: new Date("2026-10-18T10:00:00.000Z"),
      createdAt: NOW,
    };
    expect(rows).toStrictEqual([
      { ...base, metric: "requests", country: "de", outcome: "ok", value: 120 },
      { ...base, metric: "bytes_in", country: null, outcome: null, value: 1843200 },
    ]);
  });
});

describe("AmazonExclusionRule mappers", () => {
  it("reject an invalid rule with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({ value: "a++b" })
    ).toThrow(expect.objectContaining({ status: 400 }));
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ value: "a++b" })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("AmazonExclusionRule mappers categoryId", () => {
  it("reject a non-integer categoryId with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({
        value: "sony",
        categoryId: "12" as any,
      })
    ).toThrow(expect.objectContaining({ status: 400 }));
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ categoryId: 1.5 })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("AmazonExclusionRule mappers inverted", () => {
  it("reject an inverted rule without a category with status 400", () => {
    expect(() =>
      new AmazonExclusionRuleCreateMapper().toCreateInput({
        value: "sony",
        inverted: true,
      })
    ).toThrow(expect.objectContaining({ status: 400 }));
    expect(() =>
      new AmazonExclusionRuleUpdateMapper().toUpdateInput({ inverted: true })
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("AmazonExclusionRuleBatchMapper", () => {
  it("maps creates, updates and deletes", () => {
    expect(
      new AmazonExclusionRuleBatchMapper().toBatchInput({
        create: [{ value: " sony ", categoryId: 2 }],
        update: [{ id: 3, categoryId: null }],
        delete: [4],
      })
    ).toEqual({
      create: [{ value: "sony", categoryId: 2, inverted: false, createdAt: NOW }],
      update: [
        { id: 3, data: { value: undefined, categoryId: null, inverted: undefined } },
      ],
      delete: [4],
    });
  });

  it("treats missing lists as empty", () => {
    expect(new AmazonExclusionRuleBatchMapper().toBatchInput({})).toEqual({
      create: [],
      update: [],
      delete: [],
    });
  });

  it.each([
    ["a non-object body", null],
    ["a non-array list", { delete: 4 }],
    ["an invalid id", { delete: [0] }],
    ["an update without id", { update: [{ value: "sony" }] }],
    ["an invalid rule", { create: [{ value: "a +" }] }],
  ])("rejects %s with status 400", (_, dto) => {
    expect(() =>
      new AmazonExclusionRuleBatchMapper().toBatchInput(dto as any)
    ).toThrow(expect.objectContaining({ status: 400 }));
  });
});
