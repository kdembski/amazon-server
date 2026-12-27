type SentDiscordMessage = { url: string; options: unknown };

// Filled by the WebhookClient mock in tests/integration/setup.ts, cleared
// before every test.
export const discordInbox: SentDiscordMessage[] = [];

export const messagesSentToToken = (token: string) =>
  discordInbox.filter((message) => message.url.endsWith(`/${token}`));
