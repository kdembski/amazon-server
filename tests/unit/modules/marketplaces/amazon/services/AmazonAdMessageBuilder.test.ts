import { ComponentType, MessageFlags } from "discord.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EMOJIS } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { gallery, linkButton, text } from "@/shared/discord/helpers/message-components";
import { buildAd } from "../../../../../support/factories";

describe("AmazonAdMessageBuilder", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("shows the title with the ASIN, one text per country, the image and the category", () => {
    vi.stubEnv("NODE_ENV", "production");
    const ad = buildAd();

    expect(new AmazonAdMessageBuilder().build(ad, { countries: ["a", "b"] })).toEqual({
      flags: MessageFlags.IsComponentsV2,
      withComponents: true,
      allowedMentions: { parse: [] },
      components: [
        {
          type: ComponentType.Container,
          components: [
            text(`### ${ad.name}\n-# ${ad.asin}`),
            text("a"),
            text("b"),
            gallery(ad.image),
            text(`-# ${ad.category.name}`),
          ],
        },
      ],
    });
  });

  it("puts the header first, the details under the title and the sections after the countries", () => {
    const ad = buildAd();
    const message = new AmazonAdMessageBuilder().build(ad, {
      header: "H",
      details: ["A", "B"],
      countries: ["c"],
      sections: ["s1", "s2"],
    });

    expect(message.components?.[0]).toMatchObject({
      components: [
        text("H"),
        text(`### ${ad.name}\n-# A • B`),
        text("c"),
        text("s1"),
        text("s2"),
        gallery(ad.image),
        text(`-# ${ad.category.name}`),
      ],
    });
  });

  it("colors the container red in development", () => {
    vi.stubEnv("NODE_ENV", "development");

    const message = new AmazonAdMessageBuilder().build(buildAd(), { countries: [] });

    expect(message.components?.[0]).toMatchObject({ accent_color: 0xe50000 });
  });

  it("adds Google and Allegro search buttons under the container for a query", () => {
    const message = new AmazonAdMessageBuilder().build(buildAd(), { countries: [], query: " bosch gsr (x) " });

    expect(message.components?.[1]).toEqual({
      type: ComponentType.ActionRow,
      components: [
        linkButton("Szukaj", EMOJIS.google, "https://www.google.com/search?q=bosch+gsr+%28x%29"),
        linkButton("Szukaj", EMOJIS.allegro, "https://allegro.pl/listing?string=bosch+gsr+%28x%29&order=p"),
      ],
    });
  });

  it("cuts the query to 200 characters", () => {
    const message = new AmazonAdMessageBuilder().build(buildAd(), { countries: [], query: "a".repeat(250) });

    expect(message.components?.[1]).toMatchObject({
      components: [{ url: `https://www.google.com/search?q=${"a".repeat(200)}` }, {}],
    });
  });

  it("keeps the search button URLs within Discord's 512 characters for a query of diacritics", () => {
    const message = new AmazonAdMessageBuilder().build(buildAd(), { countries: [], query: "ż".repeat(200) });
    const [google, allegro] = (message.components?.[1] as { components: { url: string }[] }).components;

    expect(allegro.url.length).toBeLessThanOrEqual(512);
    expect(allegro.url.length).toBeGreaterThan(500);
    expect(google.url).toBe(`https://www.google.com/search?q=${"%C5%BC".repeat(78)}`);
  });

  it("counts the characters of every text", () => {
    const builder = new AmazonAdMessageBuilder();
    const ad = buildAd();
    const message = { header: "H", details: ["A"], countries: ["c1", "c2"], sections: ["s"], query: "q" };
    const texts = (builder.build(ad, message).components?.[0] as { components: { content?: string }[] }).components;

    expect(builder.getTextLength(ad, message)).toBe(texts.reduce((sum, { content }) => sum + (content?.length ?? 0), 0));
  });
});
