import { describe, expect, it } from "vitest";
import { DiscordChannelCreateMapper } from "@/modules/settings/mappers/DiscordChannelCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("DiscordChannelCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new DiscordChannelCreateMapper().toCreateInput({
      name: "outlier-90",
      token: "1/abc",
    });

    expect(input).toStrictEqual({
      name: "outlier-90",
      token: "1/abc",
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
