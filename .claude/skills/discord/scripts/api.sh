#!/usr/bin/env bash
# Usage: bash .claude/skills/discord/scripts/api.sh <GET|POST|PATCH|PUT|DELETE> <path> [<json>|@<body.json>]
# Calls https://discord.com/api/v10<path> as the bot; DISCORD_BOT_TOKEN comes from the repo's .env.
# Prints the response body with webhook tokens masked and "HTTP <status>" to stderr; exits non-zero on a 4xx/5xx.
set -euo pipefail

[ -f .env ] && { set -a; . ./.env; set +a; }
: "${DISCORD_BOT_TOKEN:?Missing DISCORD_BOT_TOKEN in .env}"

method="$1"
path="$2"
body="${3:-}"

curl -sS --fail-with-body -X "$method" -w '%{stderr}HTTP %{http_code}\n' \
  -H "Authorization: Bot $DISCORD_BOT_TOKEN" -H "User-Agent: DiscordBot (https://example.com, 1.0)" \
  ${body:+-H "Content-Type: application/json" --data-binary "$body"} \
  "https://discord.com/api/v10$path" |
  sed -E 's#("token": *")[^"]*#\1***#g; s#(/api/webhooks/[0-9]+/)[A-Za-z0-9_-]+#\1***#g'
