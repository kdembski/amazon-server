import { describe, expect, it } from "vitest";
import { DiscordChannelUpdateMapper } from "@/modules/settings/mappers/DiscordChannelUpdateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("DiscordChannelUpdateMapper", () => {
  it("maps the dto to an update input", () => {
    const input = new DiscordChannelUpdateMapper().toUpdateInput({ name: "outlier-90" });

    expect(input).toStrictEqual({ name: "outlier-90", token: undefined, updatedAt: FIXED_DATE });
  });
});
