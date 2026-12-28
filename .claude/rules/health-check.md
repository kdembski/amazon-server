---
paths:
  - "**/cron/**"
  - "**/modules/settings/validators/SettingValidator*"
  - "**/modules/monitoring/**"
  - "**/modules/marketplaces/*/{builders,services,validators}/*DealCheck*"
  - "**/modules/on-demand/**"
  - "prisma/schema/**"
  - "src/index.ts"
  - "src/worker.ts"
---

# Health check upkeep

When a change adds something production can fail at (cron, setting, metric, log source, outcome, table), add its check
to the matching file of the skill `health-check`, without reading the other files:

- logs, scraper metrics, business logs: `.claude/skills/health-check/logs-metrics.md`
- deal checks, on-demand queue: `.claude/skills/health-check/deal-checks.md`
- crons, backups, retention: `.claude/skills/health-check/crons.md`
- tables, prices, exchange rates, settings: `.claude/skills/health-check/data-config.md`

A new area gets its own file and a line in `## Areas` of `.claude/skills/health-check/SKILL.md`.
