import {
  APIComponentInContainer,
  APIContainerComponent,
  APIEmbed,
  APITextDisplayComponent,
  ComponentType,
  WebhookClient,
  WebhookMessageCreateOptions,
} from "discord.js";
import { DiscordMessage } from "@/shared/discord/types/discord-message.types";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

const WEBHOOK_BASE_URL = "https://discord.com/api/webhooks/";
const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 120_000, 300_000, 900_000];
const SEND_TIMEOUT_MS = 60_000;
const MAX_EMBED_TITLE_LENGTH = 256;

const isTextDisplay = (component: APIComponentInContainer): component is APITextDisplayComponent => {
  return component.type === ComponentType.TextDisplay;
};

export class DiscordService {
  private client?: WebhookClient;
  private webhookName?: string;
  private retryDelays;
  private logger;

  constructor(
    retryDelays = RETRY_DELAYS_MS,
    logger = SystemLogService.getInstance()
  ) {
    this.retryDelays = retryDelays;
    this.logger = logger;
  }

  send(options: DiscordMessage) {
    if (!this.client) throw new Error("Client has not been initialized");

    return this.sendWithRetry(this.client, this.truncateTitles(options));
  }

  // `name` identifies the webhook in logs instead of the token.
  setToken(token: string, name: string) {
    this.webhookName = name;
    // discord.js would silently resend after a timeout, ECONNRESET or 5xx, duplicating messages Discord already published.
    this.client = new WebhookClient(
      { url: WEBHOOK_BASE_URL + token },
      { rest: { retries: 0, timeout: SEND_TIMEOUT_MS } }
    );
  }

  private async sendWithRetry(client: WebhookClient, options: DiscordMessage, attempt = 0): Promise<void> {
    try {
      await client.send(options);
    } catch (error) {
      const delay = this.retryDelays[attempt];
      const context = {
        error,
        webhook: this.webhookName,
        attempt: attempt + 1,
        payload: this.getSummary(options),
      };

      if (delay === undefined) {
        this.logger.error(
          "DiscordService",
          "Discord message was not sent after all retries",
          context
        );
        return;
      }

      this.logger.warn("DiscordService", "Discord send failed, retrying", {
        ...context,
        retryInMs: delay,
      });

      await new Promise((resolve) => setTimeout(resolve, delay));
      return this.sendWithRetry(client, options, attempt + 1);
    }
  }

  // Discord rejects the whole message when an embed title is longer than 256 characters.
  private truncateTitles(options: DiscordMessage) {
    if (typeof options === "string") return options;

    const { embeds } = options as WebhookMessageCreateOptions;
    if (!embeds) return options;

    return {
      ...options,
      embeds: embeds.map((embed) => {
        const { title } = embed as APIEmbed;
        if (!title || title.length <= MAX_EMBED_TITLE_LENGTH) return embed;
        return { ...embed, title: title.slice(0, MAX_EMBED_TITLE_LENGTH - 1) + "…" };
      }),
    } as WebhookMessageCreateOptions;
  }

  private getSummary(options: DiscordMessage) {
    if (typeof options === "string") return { content: options };

    const { content, embeds, components } = options as WebhookMessageCreateOptions;

    return {
      content,
      embedTitles: embeds?.map((embed) => (embed as APIEmbed).title),
      texts: components?.flatMap((component) => {
        const { components: children = [] } = component as APIContainerComponent;
        return children.filter(isTextDisplay).map(({ content }) => content);
      }),
    };
  }
}
