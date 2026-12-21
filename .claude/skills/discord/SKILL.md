---
name: discord
description: Use when asked to list, create, rename, move, edit or delete Discord channels or categories, to manage their webhooks, or to connect a new Discord channel to the server's alerts and logs (DiscordChannel rows).
---

# Discord

Manage the channels of the Discord server `sys` (guild id `1528853372671623199`) as the bot `claude_bot`, through the
Discord REST API v10. Run the scripts from the repo root.

## Allowed

The bot has View Channels, Manage Channels and Manage Webhooks:

- list, create, rename, reorder, edit and delete channels and categories,
- list, create, edit and delete webhooks.

It has no Administrator. On `403`, stop and tell the user which permission is missing; a private channel needs the
bot's role added to it.

## Rules

- Never print or read `DISCORD_BOT_TOKEN` or webhook tokens. Call Discord only through the scripts, which mask them.
- List the channels before every change and use the ids from that list.
- Create and edit only what the user asked for.
- Before deleting a channel, category or webhook, name it and ask the user to confirm. Deleting a channel erases its
  messages for good; deleting a webhook stops the alerts sent through it.
- On `429`, wait `retry_after` seconds from the response, then retry.
- After a change, list the channels again and report the result.

## Channels

```bash
api=.claude/skills/discord/scripts/api.sh
guild=1528853372671623199

bash $api GET /guilds/$guild/channels
bash $api POST /guilds/$guild/channels '{"name":"<name>","type":0,"parent_id":"<category id>","topic":"<topic>"}'
bash $api PATCH /channels/<id> '{"name":"<new name>"}'
bash $api PATCH /guilds/$guild/channels '[{"id":"<id>","position":<n>}]'   # reorder
bash $api DELETE /channels/<id>
```

- `type`: `0` text channel, `4` category (without `parent_id`).
- `PATCH /channels/<id>` takes `name`, `topic`, `parent_id`, `position`; send only the fields to change.
- Text channel names: lower case, hyphens instead of spaces.
- Put a body with non-ASCII characters in a UTF-8 file and pass `@<file>`.

## Webhooks

```bash
bash $api GET /guilds/$guild/webhooks
bash $api GET /channels/<id>/webhooks
bash $api PATCH /webhooks/<webhook id> '{"channel_id":"<id>"}'   # move to another channel, keeps the token
bash $api DELETE /webhooks/<webhook id>
```

## Connecting a channel to the server

The server posts through webhooks stored in `DiscordChannel` rows. A `channelId` in the settings is the id of the row,
not the Discord channel id.

```bash
bash .claude/skills/discord/scripts/connect-channel.sh <discord channel id> <name>
```

- It creates the webhook and the production row, and prints the row with its `id` and the token masked.
- Nothing is sent to the channel until a setting uses the row's `id`. Change settings only when the user asks.
- Renaming or moving a Discord channel needs no change in the row.
- Before deleting a Discord channel, check with the skill `database` whether a `DiscordChannel` row uses its webhook
  (`SELECT id, name, SUBSTRING_INDEX(token, '/', 1) AS webhookId FROM DiscordChannel LIMIT 50`; never select `token`)
  and whether a `Setting` refers to that row. If so, tell the user first.
