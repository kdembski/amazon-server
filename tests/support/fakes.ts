import { vi } from "vitest";
import type { Request, Response, Router } from "express";
import type { PrismaClient } from "@prisma/client";
import type { BusinessLogService } from "@/modules/monitoring/services/BusinessLogService";
import type { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import type { ScraperMetricService } from "@/modules/monitoring/services/ScraperMetricService";
import type { ScraperStatsService } from "@/modules/monitoring/services/ScraperStatsService";
import type { ScraperConfigService } from "@/modules/monitoring/services/ScraperConfigService";
import type { DiscordService } from "@/shared/discord/DiscordService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import type { AmazonCountryOutlierDiscordService } from "@/modules/marketplaces/amazon/services/AmazonCountryOutlierDiscordService";
import type { AmazonPriceDropDiscordService } from "@/modules/marketplaces/amazon/services/AmazonPriceDropDiscordService";
import type { ExclusionRuleFingerprintRepository } from "@/modules/exclusion-rules/repositories/ExclusionRuleFingerprintRepository";
import type { SettingService } from "@/modules/settings/services/SettingService";
import type { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import type { DiscordChannelSelectDto } from "@/modules/settings/dtos/DiscordChannelDtos";
import type { SettingKey, Settings } from "@/modules/settings/types/settings.types";
import { TEST_SETTINGS } from "@tests/support/factories";

export function fakeBusinessLogService() {
  const fakes = {
    create: vi.fn().mockResolvedValue({ id: 1 }),
    getCount: vi.fn().mockResolvedValue(0),
    deleteOlderThan: vi.fn().mockResolvedValue(0),
  };
  const { create, ...rest } = fakes;
  return { service: { creatable: { create }, ...rest } as unknown as BusinessLogService, ...fakes };
}

export function fakeActivityCountService() {
  const fakes = {
    increment: vi.fn(),
    incrementBy: vi.fn(),
    flush: vi.fn().mockResolvedValue(undefined),
    getScrapedCounts: vi.fn().mockResolvedValue({ scraped: 0 }),
    getCountWithMinPrices: vi.fn().mockResolvedValue(0),
    getHourlyCountWithMinPrices: vi.fn().mockResolvedValue([]),
    getPendingCount: vi.fn().mockReturnValue(0),
  };
  return { service: fakes as unknown as ActivityCountService, ...fakes };
}

export function fakeSystemLogService() {
  const fakes = {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    deleteOlderThan: vi.fn().mockResolvedValue(0),
  };
  return { service: fakes as unknown as SystemLogService, ...fakes };
}

// The fake that tests/unit/setup.ts installs as the SystemLogService singleton.
export function unitLogger() {
  return vi.mocked(SystemLogService.getInstance());
}

export function fakeScraperMetricService() {
  const fakes = {
    add: vi.fn().mockResolvedValue(0),
    deleteOlderThan: vi.fn().mockResolvedValue(0),
  };
  return { service: fakes as unknown as ScraperMetricService, ...fakes };
}

export function fakeScraperStatsService() {
  const fakes = {
    getSummaries: vi.fn().mockResolvedValue([]),
    getSeries: vi.fn().mockResolvedValue([]),
    getCountSeries: vi.fn().mockResolvedValue([]),
    getBreakdown: vi.fn().mockResolvedValue([]),
  };
  return { service: fakes as unknown as ScraperStatsService, ...fakes };
}

export function fakeScraperConfigService() {
  const fakes = {
    get: vi.fn(),
  };
  return { service: fakes as unknown as ScraperConfigService, ...fakes };
}

export function fakeAmazonCountryOutlierDiscordService() {
  const fakes = {
    send: vi.fn().mockResolvedValue(undefined),
    getCountries: vi.fn().mockReturnValue(["countries"]),
  };
  return { service: fakes as unknown as AmazonCountryOutlierDiscordService, ...fakes };
}

// Keys missing in `values` come from TEST_SETTINGS; pass a key as undefined for a missing setting.
export function fakeSettingService(
  values: { [K in SettingKey]?: Settings[K] | undefined } = {},
  channels: DiscordChannelSelectDto[] = []
) {
  const get = vi.fn(async (key: SettingKey) => {
    return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : TEST_SETTINGS[key];
  });
  // Same naming and order as SettingService, read from `values` and `channels`
  const getRuleGroupChannels = async (key: "countryOutlier.ruleGroups" | "priceDrop.ruleGroups") => {
    const groups = (await get(key)) as Settings[typeof key] | undefined;
    const ids = [...new Set((groups ?? []).flat().map((rule) => rule.channelId))];
    return ids.map((id) => ({
      id,
      name: channels.find((channel) => channel.id === id)?.name ?? `#${id}`,
    }));
  };
  const fakes = {
    get,
    getAll: vi.fn().mockResolvedValue([]),
    getChannels: vi.fn().mockResolvedValue(channels),
    set: vi.fn(),
    invalidate: vi.fn(),
    getCountryOutlierChannels: vi.fn(() => getRuleGroupChannels("countryOutlier.ruleGroups")),
    getPriceDropChannels: vi.fn(() => getRuleGroupChannels("priceDrop.ruleGroups")),
    getKeysReferencingChannel: vi.fn().mockResolvedValue([]),
  };
  return { service: fakes as unknown as SettingService, ...fakes };
}

export function fakeDiscordChannelService() {
  const fakes = {
    send: vi.fn().mockResolvedValue(undefined),
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  return { service: fakes as unknown as DiscordChannelService, ...fakes };
}

export function fakeAmazonPriceDropDiscordService() {
  const fakes = {
    send: vi.fn().mockResolvedValue(undefined),
    getCountries: vi.fn().mockReturnValue(["countries"]),
  };
  return { service: fakes as unknown as AmazonPriceDropDiscordService, ...fakes };
}

export function fakeDiscordService() {
  const fakes = {
    send: vi.fn(),
    setToken: vi.fn(),
  };
  return { service: fakes as unknown as DiscordService, ...fakes };
}

export function fakeResponse() {
  const json = vi.fn();
  const send = vi.fn();
  const status = vi.fn();
  const response = { json, send, status } as unknown as Response;
  status.mockReturnValue(response);
  return { response, json, send, status };
}

export function fakeRequest(
  overrides: {
    params?: Record<string, string>;
    query?: Record<string, string>;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
) {
  return {
    params: {},
    query: {},
    body: undefined,
    headers: {},
    ...overrides,
  } as unknown as Request<any, any, any, any>;
}

type RouteCall = { method: string; path?: string; handler: unknown };

export function fakeRouter() {
  const calls: RouteCall[] = [];
  // Express semantics: `use(handler)` vs `use(path, handler)` /
  // `get(path, handler)`. Decide by arity, not by the first argument's type,
  // so string tags returned by fakeSubRouter are recorded as handlers.
  const record = (method: string) =>
    vi.fn((...args: unknown[]) => {
      if (args.length >= 2 && typeof args[0] === "string") {
        calls.push({ method, path: args[0], handler: args[1] });
      } else {
        calls.push({ method, handler: args[0] });
      }
    });
  const router = {
    get: record("get"),
    post: record("post"),
    put: record("put"),
    delete: record("delete"),
    use: record("use"),
  } as unknown as Router;
  return { router, calls };
}

// Registration order as [method, path] for routes and [method, tag] for
// mounted sub-routers (see fakeSubRouter).
export const routeTable = (calls: RouteCall[]) =>
  calls.map((c) => (c.method === "use" ? [c.method, c.handler] : [c.method, c.path]));

export function fakeSubRouter<T>(tag: string) {
  const build = vi.fn().mockReturnValue({ router: tag });
  return { build } as unknown as T;
}

function fakeDelegate() {
  return {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findFirstOrThrow: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
    aggregate: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

export function fakePrisma() {
  const delegates = {
    amazonAd: fakeDelegate(),
    amazonAdPrice: fakeDelegate(),
    amazonAdMissing: fakeDelegate(),
    amazonAdCategory: fakeDelegate(),
    amazonCountry: fakeDelegate(),
    amazonCountryRoute: fakeDelegate(),
    country: fakeDelegate(),
    currency: fakeDelegate(),
    currencyExchangeRate: fakeDelegate(),
    businessLog: fakeDelegate(),
    systemLog: { ...fakeDelegate(), groupBy: vi.fn() },
    amazonExclusionRule: fakeDelegate(),
    scraperMetric: { ...fakeDelegate(), groupBy: vi.fn() },
    scraperMetricHourly: { ...fakeDelegate(), groupBy: vi.fn() },
    scraperConfig: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
    exclusionRuleFingerprint: { findUnique: vi.fn(), upsert: vi.fn() },
    amazonCountryOutlierReport: { findUnique: vi.fn(), upsert: vi.fn() },
    setting: { findMany: vi.fn(), upsert: vi.fn() },
    discordChannel: fakeDelegate(),
  };
  const $executeRaw = vi.fn().mockResolvedValue(1);
  const $queryRaw = vi.fn().mockResolvedValue([]);
  const $transaction = vi.fn((operations: unknown[]) => Promise.all(operations));
  const prisma = { ...delegates, $executeRaw, $queryRaw, $transaction } as unknown as PrismaClient;
  return { prisma, $executeRaw, $queryRaw, $transaction, ...delegates };
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function resetSingleton(klass: unknown) {
  (klass as { instance?: unknown }).instance = undefined;
}

// Keeps the stored fingerprints in memory, like the table would
export function fakeExclusionRuleFingerprintRepository(
  stored = new Map<string, Map<string, string>>()
) {
  const fakes = {
    getByMarketplace: vi.fn(async (marketplace: string) => stored.get(marketplace)),
    set: vi.fn(async (marketplace: string, fingerprint: Map<string, string>) => {
      stored.set(marketplace, fingerprint);
    }),
  };
  return { repository: fakes as unknown as ExclusionRuleFingerprintRepository, stored, ...fakes };
}
