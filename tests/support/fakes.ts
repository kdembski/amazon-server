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
import { TEST_SETTINGS } from "./factories";

export function fakeBusinessLogService() {
  const create = vi.fn().mockResolvedValue({ id: 1 });
  const getCount = vi.fn().mockResolvedValue(0);
  const deleteOlderThan = vi.fn().mockResolvedValue(0);
  const service = {
    creatable: { create },
    getCount,
    deleteOlderThan,
  } as unknown as BusinessLogService;
  return { service, create, getCount, deleteOlderThan };
}

export function fakeActivityCountService() {
  const increment = vi.fn();
  const incrementBy = vi.fn();
  const flush = vi.fn().mockResolvedValue(undefined);
  const getScrapedCounts = vi.fn().mockResolvedValue({ scraped: 0 });
  const getCountWithMinPrices = vi.fn().mockResolvedValue(0);
  const getHourlyCountWithMinPrices = vi.fn().mockResolvedValue([]);
  const getPendingCount = vi.fn().mockReturnValue(0);
  const service = {
    getPendingCount,
    increment,
    incrementBy,
    flush,
    getScrapedCounts,
    getCountWithMinPrices,
    getHourlyCountWithMinPrices,
  } as unknown as ActivityCountService;
  return {
    service,
    increment,
    incrementBy,
    flush,
    getScrapedCounts,
    getCountWithMinPrices,
    getHourlyCountWithMinPrices,
    getPendingCount,
  };
}

export function fakeSystemLogService() {
  const error = vi.fn();
  const warn = vi.fn();
  const info = vi.fn();
  const deleteOlderThan = vi.fn().mockResolvedValue(0);
  const service = {
    error,
    warn,
    info,
    deleteOlderThan,
  } as unknown as SystemLogService;
  return { service, error, warn, info, deleteOlderThan };
}

// The fake that tests/unit/setup.ts installs as the SystemLogService singleton.
export function unitLogger() {
  return vi.mocked(SystemLogService.getInstance());
}

export function fakeScraperMetricService() {
  const add = vi.fn().mockResolvedValue(0);
  const deleteOlderThan = vi.fn().mockResolvedValue(0);
  const service = { add, deleteOlderThan } as unknown as ScraperMetricService;
  return { service, add, deleteOlderThan };
}

export function fakeScraperStatsService() {
  const getSummaries = vi.fn().mockResolvedValue([]);
  const getSeries = vi.fn().mockResolvedValue([]);
  const getCountSeries = vi.fn().mockResolvedValue([]);
  const getBreakdown = vi.fn().mockResolvedValue([]);
  const service = {
    getSummaries,
    getSeries,
    getCountSeries,
    getBreakdown,
  } as unknown as ScraperStatsService;
  return { service, getSummaries, getSeries, getCountSeries, getBreakdown };
}

export function fakeScraperConfigService() {
  const get = vi.fn();
  const service = { get } as unknown as ScraperConfigService;
  return { service, get };
}

export function fakeAmazonCountryOutlierDiscordService() {
  const send = vi.fn().mockResolvedValue(undefined);
  const getCountries = vi.fn().mockReturnValue(["countries"]);
  const service = { send, getCountries } as unknown as AmazonCountryOutlierDiscordService;
  return { service, send, getCountries };
}

// Keys missing in `values` come from TEST_SETTINGS; pass a key as undefined for a missing setting.
export function fakeSettingService(
  values: { [K in SettingKey]?: Settings[K] | undefined } = {},
  channels: DiscordChannelSelectDto[] = []
) {
  const get = vi.fn(async (key: SettingKey) => {
    return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : TEST_SETTINGS[key];
  });
  const getAll = vi.fn().mockResolvedValue([]);
  const getChannels = vi.fn().mockResolvedValue(channels);
  const set = vi.fn();
  const invalidate = vi.fn();
  // Same naming and order as SettingService, read from `values` and `channels`
  const getRuleGroupChannels = async (key: "countryOutlier.ruleGroups" | "priceDrop.ruleGroups") => {
    const groups = (await get(key)) as Settings[typeof key] | undefined;
    const ids = [...new Set((groups ?? []).flat().map((rule) => rule.channelId))];
    return ids.map((id) => ({
      id,
      name: channels.find((channel) => channel.id === id)?.name ?? `#${id}`,
    }));
  };
  const getCountryOutlierChannels = vi.fn(() => getRuleGroupChannels("countryOutlier.ruleGroups"));
  const getPriceDropChannels = vi.fn(() => getRuleGroupChannels("priceDrop.ruleGroups"));
  const getKeysReferencingChannel = vi.fn().mockResolvedValue([]);
  const service = {
    get,
    getAll,
    getChannels,
    set,
    invalidate,
    getCountryOutlierChannels,
    getPriceDropChannels,
    getKeysReferencingChannel,
  } as unknown as SettingService;
  return {
    service,
    get,
    getAll,
    getChannels,
    set,
    invalidate,
    getCountryOutlierChannels,
    getPriceDropChannels,
    getKeysReferencingChannel,
  };
}

export function fakeDiscordChannelService() {
  const send = vi.fn().mockResolvedValue(undefined);
  const getAll = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const remove = vi.fn();
  const service = {
    send,
    getAll,
    create,
    update,
    delete: remove,
  } as unknown as DiscordChannelService;
  return { service, send, getAll, create, update, delete: remove };
}

export function fakeAmazonPriceDropDiscordService() {
  const send = vi.fn().mockResolvedValue(undefined);
  const getCountries = vi.fn().mockReturnValue(["countries"]);
  const service = { send, getCountries } as unknown as AmazonPriceDropDiscordService;
  return { service, send, getCountries };
}

export function fakeDiscordService() {
  const send = vi.fn();
  const setToken = vi.fn();
  const service = { send, setToken } as unknown as DiscordService;
  return { service, send, setToken };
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

export type RouteCall = { method: string; path?: string; handler: unknown };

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

export function fakeDelegate() {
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
    scraperMetric: {
      ...fakeDelegate(),
      createMany: vi.fn(),
      groupBy: vi.fn(),
    },
    scraperMetricHourly: { ...fakeDelegate(), groupBy: vi.fn(), deleteMany: vi.fn() },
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
  const getByMarketplace = vi.fn(async (marketplace: string) => stored.get(marketplace));
  const set = vi.fn(async (marketplace: string, fingerprint: Map<string, string>) => {
    stored.set(marketplace, fingerprint);
  });
  const repository = { getByMarketplace, set } as unknown as ExclusionRuleFingerprintRepository;
  return { repository, stored, getByMarketplace, set };
}
