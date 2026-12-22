import {
  APIActionRowComponent,
  APIButtonComponentWithURL,
  APIContainerComponent,
  APIMessageTopLevelComponent,
  ComponentType,
  MessageFlags,
  WebhookMessageCreateOptions,
} from "discord.js";
import { EMOJIS } from "@/modules/marketplaces/amazon/helpers/discord-emojis";
import { AmazonAdSelectDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { AmazonAdMessage } from "@/modules/marketplaces/amazon/types/amazon-ad-message";
import { gallery, linkButton, text } from "@/shared/discord/helpers/message-components";

const MAX_QUERY_LENGTH = 200;

// The Discord Components V2 message of an alert about an ad; red in development
export class AmazonAdMessageBuilder {
  build(ad: AmazonAdSelectDto, message: AmazonAdMessage): WebhookMessageCreateOptions {
    const { body, footer } = this.getTexts(ad, message);
    const container: APIContainerComponent = {
      type: ComponentType.Container,
      components: [...body.map(text), gallery(ad.image), text(footer)],
      ...(process.env.NODE_ENV === "development" && { accent_color: 0xe50000 }),
    };
    const components: APIMessageTopLevelComponent[] = [container];
    if (message.query) components.push(this.getSearchButtons(message.query));
    return { flags: MessageFlags.IsComponentsV2, withComponents: true, allowedMentions: { parse: [] }, components };
  }

  // Discord rejects a message whose texts exceed 4000 characters.
  getTextLength(ad: AmazonAdSelectDto, message: AmazonAdMessage) {
    const { body, footer } = this.getTexts(ad, message);
    return [...body, footer].join("").length;
  }

  private getTexts(ad: AmazonAdSelectDto, { header, details = [ad.asin], countries, sections = [] }: AmazonAdMessage) {
    const title = `### ${ad.name}\n-# ${details.join(" • ")}`;
    return { body: [...(header ? [header] : []), title, ...countries, ...sections], footer: `-# ${ad.category.name}` };
  }

  // encodeURIComponent leaves parentheses, which Discord would cut a link at.
  private getSearchButtons(query: string): APIActionRowComponent<APIButtonComponentWithURL> {
    const words = encodeURIComponent(query.trim().slice(0, MAX_QUERY_LENGTH))
      .replace(/%20/g, "+")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29");
    return {
      type: ComponentType.ActionRow,
      components: [
        linkButton("Szukaj", EMOJIS.google, `https://www.google.com/search?q=${words}`),
        linkButton("Szukaj", EMOJIS.allegro, `https://allegro.pl/listing?string=${words}&order=p`),
      ],
    };
  }
}
