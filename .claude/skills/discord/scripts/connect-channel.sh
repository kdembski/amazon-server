#!/usr/bin/env bash
# Usage: bash .claude/skills/discord/scripts/connect-channel.sh <discord channel id> <name>
# Creates a webhook in the Discord channel and a DiscordChannel row with it on the production server.
# Never prints the webhook token; deletes the webhook when the server rejects the row.
set -euo pipefail

[ -f .env ] && { set -a; . ./.env; set +a; }
: "${DISCORD_BOT_TOKEN:?Missing DISCORD_BOT_TOKEN in .env}"
: "${API_URL:?Missing API_URL in .env}"
: "${API_TOKEN:?Missing API_TOKEN in .env}"

channel_id="$1"
name="$2"
discord() {
  curl -sS --fail-with-body -H "Authorization: Bot $DISCORD_BOT_TOKEN" \
    -H "User-Agent: DiscordBot (https://example.com, 1.0)" -H "Content-Type: application/json" "$@"
}

webhook="$(node -p 'JSON.stringify({ name: process.argv[1] })' -- "$name" |
  discord --data-binary @- "https://discord.com/api/v10/channels/$channel_id/webhooks")" || {
  echo "Creating the webhook failed: $webhook" >&2
  exit 1
}
token="$(node -p 'const w = JSON.parse(process.argv[1]); `${w.id}/${w.token}`' -- "$webhook")"

node -p 'JSON.stringify({ name: process.argv[1], token: process.argv[2] })' -- "$name" "$token" |
  curl -sS --fail-with-body -H "Authorization: Bearer $API_TOKEN" -H "Content-Type: application/json" \
    --data-binary @- "$API_URL/discord-channels" || {
  echo "Creating the DiscordChannel row failed, deleting the webhook." >&2
  discord -X DELETE "https://discord.com/api/v10/webhooks/${token%%/*}"
  exit 1
}
