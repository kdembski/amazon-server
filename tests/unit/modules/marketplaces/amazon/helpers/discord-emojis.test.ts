import { describe, expect, it } from "vitest";
import { EMOJIS, formatEmoji, getFlag } from "@/modules/marketplaces/amazon/helpers/discord-emojis";

describe("discord-emojis", () => {
  it("formats an emoji as Discord markdown", () => {
    expect(formatEmoji(EMOJIS.check)).toBe("<:check:1584846573450432554>");
  });

  it("gives the server flag of a country code in any case", () => {
    expect(getFlag("PL")).toBe("<:flag_pl:1584841943030960230>");
  });

  it("gives the Unicode flag of a country without a server flag", () => {
    expect(getFlag("tr")).toBe("🇹🇷");
  });
});
