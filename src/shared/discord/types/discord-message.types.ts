import { MessagePayload, WebhookMessageCreateOptions } from "discord.js";

export type DiscordMessage = string | MessagePayload | WebhookMessageCreateOptions;
