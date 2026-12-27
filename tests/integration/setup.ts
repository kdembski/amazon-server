import "@tests/integration/env";
import { afterAll, beforeEach, vi } from "vitest";
import { prisma, truncateAll } from "@tests/support/integration/db";
import { discordInbox } from "@tests/support/integration/discordInbox";
import { PlnExchangeRateCache } from "@/modules/currency/services/PlnExchangeRateCache";
import { ActivityCounter } from "@/modules/monitoring/services/ActivityCounter";
import { SettingCache } from "@/modules/settings/services/SettingCache";
import { seedDiscordChannels, seedSettings } from "@tests/support/integration/seed";

// The enums the message builders use stay real; only the webhook client is replaced.
vi.mock("discord.js", async (importOriginal) => {
  const { discordInbox } = await import("@tests/support/integration/discordInbox");
  const { ButtonStyle, ComponentType, MessageFlags } = await importOriginal<typeof import("discord.js")>();
  return {
    ButtonStyle,
    ComponentType,
    MessageFlags,
    WebhookClient: class {
      private url: string;
      constructor(options: { url: string }) {
        this.url = options.url;
      }
      send(options: unknown) {
        discordInbox.push({ url: this.url, options });
        return Promise.resolve();
      }
    },
  };
});

vi.mock("@/modules/monitoring/services/SystemService", () => ({
  SystemService: { getInstance: () => ({}) },
}));

beforeEach(async () => {
  await truncateAll();
  // Managers built by createApp() (via createModules()) hold the instance captured at app start, so
  // the cache is reset in place.
  PlnExchangeRateCache.getInstance().rates = undefined;
  ActivityCounter.getInstance().counts = new Map();
  const settingCache = SettingCache.getInstance();
  settingCache.refreshedAt = undefined;
  settingCache.values = undefined;
  settingCache.channels = undefined;
  settingCache.clients.clear();
  settingCache.missingLogThrottle.clear();
  await seedDiscordChannels();
  await seedSettings();
  discordInbox.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});
