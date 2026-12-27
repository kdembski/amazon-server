import { ButtonStyle, ComponentType } from "discord.js";
import { describe, expect, it } from "vitest";
import { gallery, linkButton, text } from "@/modules/marketplaces/amazon/helpers/message-components";

describe("message-components", () => {
  it("builds a text display", () => {
    expect(text("a")).toEqual({ type: ComponentType.TextDisplay, content: "a" });
  });

  it("builds a link button with an emoji", () => {
    const emoji = { name: "google", id: "1" };
    expect(linkButton("Szukaj", emoji, "https://example.com")).toEqual({
      type: ComponentType.Button,
      style: ButtonStyle.Link,
      label: "Szukaj",
      emoji,
      url: "https://example.com",
    });
  });

  it("builds a media gallery of one image", () => {
    expect(gallery("https://example.com/a.jpg")).toEqual({
      type: ComponentType.MediaGallery,
      items: [{ media: { url: "https://example.com/a.jpg" } }],
    });
  });
});
