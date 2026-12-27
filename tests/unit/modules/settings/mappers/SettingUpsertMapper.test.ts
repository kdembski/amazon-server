import { describe, expect, it } from "vitest";
import { SettingUpsertMapper } from "@/modules/settings/mappers/SettingUpsertMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("SettingUpsertMapper", () => {
  it("maps the key and value to a create input", () => {
    const input = new SettingUpsertMapper().toCreateInput(
      "countryOutlier.dropSinceSentPercent",
      40
    );

    expect(input).toStrictEqual({
      key: "countryOutlier.dropSinceSentPercent",
      value: 40,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it("maps the value to an update input", () => {
    const input = new SettingUpsertMapper().toUpdateInput([
      [{ channelId: 1, belowMedianPercent: 50 }],
    ]);

    expect(input).toStrictEqual({
      value: [[{ channelId: 1, belowMedianPercent: 50 }]],
      updatedAt: FIXED_DATE,
    });
  });
});
