import { LogThrottle } from "@/shared/logging/services/LogThrottle";
import { DiscordChannelSelectDto } from "@/modules/settings/dtos/DiscordChannelDtos";
import { TimedCache } from "@/shared/common/utils/TimedCache";
import { DiscordService } from "@/shared/discord/DiscordService";

// The worker rereads the settings the api process stores.
const SETTING_TTL_MS = 60_000;
const MISSING_LOG_INTERVAL_MS = 60_000;

interface StoredSettings {
  values: Map<string, unknown>;
  channels: DiscordChannelSelectDto[];
}

export class SettingCache {
  private static instance: SettingCache;
  stored = new TimedCache<StoredSettings>(SETTING_TTL_MS);
  refreshFailing = false;
  // one error a minute per missing setting key
  missingLogThrottle = new LogThrottle(MISSING_LOG_INTERVAL_MS);
  // keyed by token, so a changed token gets a new client
  clients = new Map<string, DiscordService>();

  private constructor() {}

  public static getInstance(): SettingCache {
    if (!SettingCache.instance) {
      SettingCache.instance = new SettingCache();
    }

    return SettingCache.instance;
  }
}
