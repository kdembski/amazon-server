import { DiscordFormatter } from "@/shared/common/utils/DiscordFormatter";
import { describe, expect, it, vi } from "vitest";
import { DiscordLogService } from "@/modules/monitoring/services/DiscordLogService";
import { SystemService } from "@/modules/monitoring/services/SystemService";
import { fakeDiscordChannelService, fakeSettingService } from "../../../../support/fakes";

const SP4 = DiscordFormatter.spacing(4);
const setup = () => {
  const discord = fakeDiscordChannelService();
  const getDiskSpace = vi
    .fn()
    .mockResolvedValue({ used: 10, total: 100, percentage: 10 });
  const system = {
    getCpuUsage: () => 12.34,
    getMemoryUsage: async () => 56,
    getDiskSpace,
  } as unknown as SystemService;
  const service = new DiscordLogService(
    discord.service,
    system,
    fakeSettingService({ "reports.channelId": 9 }).service
  );
  const lastEmbed = () => discord.send.mock.calls.at(-1)![1].embeds[0];
  return { service, discord, getDiskSpace, lastEmbed };
};

describe("DiscordLogService.send", () => {
  it("forwards to the reports channel of the settings", async () => {
    const { service, discord } = setup();
    await service.send("text");
    expect(discord.send).toHaveBeenCalledWith(9, "text");
  });
});

describe("DiscordLogService.sendHourly", () => {
  it("renders channel counts and server stats", async () => {
    const { service, lastEmbed } = setup();

    await service.sendHourly(
      {
        scraped: 1234,
        comparable: 5678,
        minPrices: 4,
        channels: [
          { name: "50%", count: 1 },
          { name: "90%", count: 3 },
        ],
        priceDropChannels: [{ name: "price-drop", count: 7 }],
      }
    );

    expect(lastEmbed()).toEqual({
      title: "Hourly status",
      description: ["Scraped: **1 234**", "4+ prices: **5 678**"].join(SP4),
      fields: [
        {
          name: "Channels",
          value: ["50%: **1**", "90%: **3**", "price-drop: **7**"].join(SP4),
        },
        { name: "Server", value: ["CPU: **12.3%**", "RAM: **56%**"].join(SP4) },
      ],
    });
  });

});

describe("DiscordLogService without settings", () => {
  it("omits the price count and the price drop line", async () => {
    const { service, lastEmbed } = setup();

    await service.sendHourly(
      { scraped: 5, channels: [{ name: "50%", count: 1 }], priceDropChannels: [] }
    );
    await service.sendDaily([], { scraped: 9 });

    const daily = lastEmbed();
    expect(daily.description).toBe("Scraped: **9**");
  });

  it("renders the hourly embed without a price drop line", async () => {
    const { service, lastEmbed } = setup();

    await service.sendHourly({ scraped: 5, channels: [{ name: "50%", count: 1 }], priceDropChannels: [] });

    expect(lastEmbed().description).toBe("Scraped: **5**");
    expect(lastEmbed().fields[0].value).toBe("50%: **1**");
  });

  it("shows 0 for a missing comparable count", async () => {
    const { service, lastEmbed } = setup();

    await service.sendDaily([], { scraped: 9, minPrices: 3 });

    expect(lastEmbed().description).toBe(["Scraped: **9**", "3+ prices: **0**"].join(SP4));
  });
});

describe("DiscordLogService.sendDaily", () => {
  const sectionFields = [
    { name: "Collected asins", value: "a" },
    { name: "Exchange rates", value: "b" },
  ];

  it("renders section fields in order followed by disk usage", async () => {
    const { service, lastEmbed } = setup();

    await service.sendDaily(sectionFields, { scraped: 890, comparable: 12, minPrices: 3 });

    expect(lastEmbed()).toEqual({
      title: "Daily status",
      description: ["Scraped: **890**", "3+ prices: **12**"].join(SP4),
      fields: [
        ...sectionFields,
        { name: "Server", value: "Disk space: **10**/**100** *(10%)*" },
      ],
    });
  });

  it("omits the server field when disk info is unavailable", async () => {
    const { service, getDiskSpace, lastEmbed } = setup();
    getDiskSpace.mockResolvedValue(undefined);

    await service.sendDaily(sectionFields, { scraped: 0, comparable: 0, minPrices: 3 });

    expect(lastEmbed().fields).toEqual(sectionFields);
  });
});
