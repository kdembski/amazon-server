import { describe, expect, it } from "vitest";
import { EMOJIS, formatEmoji, getFlag, getSiteIcon } from "@/modules/marketplaces/amazon/helpers/discord-emojis";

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

  it("gives the icon of a search site in any case", () => {
    expect(getSiteIcon("skąpiec")).toBe("<:skapiec:1584865636260126921>");
    expect(getSiteIcon("Allegro")).toBe("<:allegro:1584865629779923035>");
    expect(getSiteIcon("CENEO")).toBe("<:ceneo:1584865632405430286>");
  });

  it("gives no icon for an unknown site", () => {
    expect(getSiteIcon("eBay")).toBeNull();
  });
});
