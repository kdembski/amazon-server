import { LogThrottle } from "@/shared/logging/services/LogThrottle";
import { DiscordChannelSelectDto } from "@/modules/settings/dtos/DiscordChannelDtos";
import { DiscordService } from "@/shared/discord/DiscordService";

const MISSING_LOG_INTERVAL_MS = 60_000;

export class SettingCache {
  private static instance: SettingCache;
  values?: Map<string, unknown>;
  channels?: DiscordChannelSelectDto[];
  refreshedAt?: number;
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
