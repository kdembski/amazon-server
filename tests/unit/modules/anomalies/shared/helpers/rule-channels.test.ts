import { describe, expect, it } from "vitest";
import { getRuleChannels } from "@/modules/anomalies/shared/helpers/rule-channels";

describe("getRuleChannels", () => {
  it("gives every channel once, in the mode of its first rule", () => {
    const rules = [
      { channelId: 2, dealCheck: true },
      { channelId: 1 },
      { channelId: 2, dealCheck: false },
      { channelId: 1, dealCheck: true },
    ];

    expect(getRuleChannels(rules)).toEqual([
      { channelId: 2, dealCheck: true },
      { channelId: 1, dealCheck: false },
    ]);
  });
});
