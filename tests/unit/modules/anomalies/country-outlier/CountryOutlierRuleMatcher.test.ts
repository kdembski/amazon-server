import { describe, expect, it } from "vitest";
import { CountryOutlierRuleMatcher } from "@/modules/anomalies/country-outlier/CountryOutlierRuleMatcher";
import { Settings } from "@/modules/settings/types/settings.types";
import { buildListingPrice } from "../../../../support/factories";
import { fakeSettingService } from "../../../../support/fakes";

const prices = (...values: number[]) =>
  values.map((value) => buildListingPrice({ value }));

const matcher = (values: { [K in keyof Settings]?: Settings[K] | undefined } = {}) =>
  new CountryOutlierRuleMatcher(fakeSettingService(values).service);

const matchedChannels = async (values: number[], settings: Partial<Settings> = {}) => {
  const channels = await matcher(settings).getChannels(prices(...values), prices(...values).slice(0, 1));
  return channels.map((channel) => channel.channelId);
};

// whether a single rule matches, with the global minPrices setting
const isMatched = async (
  rule: Settings["countryOutlier.ruleGroups"][number][number],
  values: number[],
  history = [10],
  minPrices = 3
) => {
  const single = matcher({ "countryOutlier.ruleGroups": [[rule]], "countryOutlier.minPrices": minPrices });
  const channels = await single.getChannels(prices(...values), prices(...history));
  return channels.length > 0;
};

describe("CountryOutlierRuleMatcher", () => {
  it.each([
    { values: [9, 100, 120], channels: [3, 4] },
    { values: [25, 100, 120], channels: [2, 4] },
    { values: [45, 100, 120], channels: [1] },
    { values: [49.99, 400, 400], channels: [2, 4] },
    { values: [50, 500, 500], channels: [2, 5] },
    { values: [60, 300, 300], channels: [2, 5] },
    { values: [199.99, 1000, 1000], channels: [2, 5] },
    { values: [200, 1000, 1000], channels: [2, 6] },
  ])("matches channels $channels for prices $values with the default rules", async ({ values, channels }) => {
    expect(await matchedChannels(values)).toEqual(channels);
  });

  it("matches nothing below 50% difference", async () => {
    expect(await matchedChannels([60, 100, 120])).toEqual([]);
  });

  it("builds the rules from the setting and takes the first match of each group", async () => {
    const settings: Partial<Settings> = {
      "countryOutlier.ruleGroups": [
        [
          { channelId: 8, belowMedianPercent: 80 },
          { channelId: 9, belowMedianPercent: 30 },
        ],
        [{ channelId: 10, belowMedianPercent: 30, minPln: 100 }],
      ],
    };

    expect(await matchedChannels([60, 100, 120], settings)).toEqual([9]);
  });

  it("tries the next rule of a group when a rule needs more countries", async () => {
    const settings: Partial<Settings> = {
      "countryOutlier.ruleGroups": [
        [
          { channelId: 8, belowMedianPercent: 50, minPrices: 4 },
          { channelId: 9, belowMedianPercent: 50 },
        ],
      ],
    };

    expect(await matchedChannels([10, 100, 120], settings)).toEqual([9]);
    expect(await matchedChannels([10, 100, 120, 130], settings)).toEqual([8]);
  });

  it.each([
    "countryOutlier.ruleGroups",
    "countryOutlier.minPrices",
  ] as const)(
    "matches nothing without the %s setting",
    async (key) => {
      const channels = await matcher({ [key]: undefined }).getChannels(prices(9, 100, 120), prices(9));
      expect(channels).toEqual([]);
    }
  );

  it("matches nothing without rule groups", async () => {
    expect(await matchedChannels([9, 100, 120], { "countryOutlier.ruleGroups": [] })).toEqual([]);
  });

  it("matches nothing when the cheapest price is not reportable", async () => {
    const list = [
      buildListingPrice({ value: 10, reportable: false }),
      ...prices(100, 120),
    ];

    expect(await matcher().getChannels(list, list.slice(0, 1))).toEqual([]);
  });

  it("matches nothing when the cheapest country is inactive", async () => {
    const list = [
      buildListingPrice({ value: 10, country: { active: false } }),
      ...prices(100, 120),
    ];

    expect(await matcher().getChannels(list, list.slice(0, 1))).toEqual([]);
  });

  it("falls through a dropPercent rule to the next rule of its group when the drop is too small", async () => {
    const settings: Partial<Settings> = {
      "countryOutlier.ruleGroups": [
        [
          { channelId: 10, belowMedianPercent: 70, dropPercent: 50, dealCheck: true },
          { channelId: 2, belowMedianPercent: 70 },
        ],
      ],
    };
    const getChannels = (history: number[]) => matcher(settings).getChannels(prices(25, 100, 120), prices(...history));

    expect(await getChannels([25, 50])).toEqual([{ channelId: 10, dealCheck: true }]);
    expect(await getChannels([25, 40])).toEqual([{ channelId: 2, dealCheck: false }]);
    expect(await getChannels([25])).toEqual([{ channelId: 2, dealCheck: false }]);
  });

  it("matches when the cheapest price is at least belowMedianPercent below the median", async () => {
    const rule = { channelId: 1, belowMedianPercent: 50 };

    expect(await isMatched(rule, [50, 100, 100])).toBe(true);
    expect(await isMatched(rule, [51, 100, 100])).toBe(false);
  });

  it("also requires the cheapest price in the PLN range", async () => {
    const rule = { channelId: 5, belowMedianPercent: 70, minPln: 50, maxPln: 200 };

    expect(await isMatched(rule, [50, 1000, 1000])).toBe(true);
    expect(await isMatched(rule, [200, 1000, 1000])).toBe(false);
    expect(await isMatched(rule, [49, 1000, 1000])).toBe(false);
    expect(await isMatched(rule, [150, 300, 300])).toBe(false);
  });

  it("requires the rule's minPrices countries", async () => {
    const rule = { channelId: 1, belowMedianPercent: 50, minPrices: 4 };

    expect(await isMatched(rule, [50, 100, 100])).toBe(false);
    expect(await isMatched(rule, [50, 100, 100, 100])).toBe(true);
  });

  it("keeps the global minPrices as the floor", async () => {
    const lower = { channelId: 1, belowMedianPercent: 50, minPrices: 2 };
    const without = { channelId: 1, belowMedianPercent: 50 };

    expect(await isMatched(lower, [50, 100])).toBe(false);
    expect(await isMatched(lower, [50, 100, 100])).toBe(true);
    expect(await isMatched(without, [50, 100, 100], [10], 4)).toBe(false);
  });

  describe("with dropPercent", () => {
    const rule = { channelId: 10, belowMedianPercent: 70, dropPercent: 50 };
    const matching = [25, 100, 100];

    it("matches when the cheapest country's newest price is dropPercent below its lowest older price", async () => {
      expect(await isMatched(rule, matching, [50, 100])).toBe(true);
      expect(await isMatched(rule, matching, [51, 100])).toBe(false);
    });

    it("does not match without an older price", async () => {
      expect(await isMatched(rule, matching, [50])).toBe(false);
    });

    it("still requires belowMedianPercent", async () => {
      expect(await isMatched(rule, [31, 100, 100], [10, 100])).toBe(false);
    });
  });

  it("returns a channel matched by rules of two groups once, in the mode of the earlier group", async () => {
    const plain = { channelId: 5, belowMedianPercent: 50 };
    const deal = { ...plain, dealCheck: true };
    const getChannels = (groups: Settings["countryOutlier.ruleGroups"]) => {
      return matcher({ "countryOutlier.ruleGroups": groups }).getChannels(prices(10, 100, 120), prices(10));
    };

    expect(await getChannels([[deal], [plain]])).toEqual([{ channelId: 5, dealCheck: true }]);
    expect(await getChannels([[plain], [deal]])).toEqual([{ channelId: 5, dealCheck: false }]);
  });
});
