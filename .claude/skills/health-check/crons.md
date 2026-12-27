# Crons

`Q=~/.claude/skills/database/scripts/query.sh; bash $Q "..."`. Times in UTC.

A cron that stops running logs nothing, so check that each expected info log is there:

```sql
SELECT source, COUNT(*) c, MAX(createdAt) last FROM SystemLog
WHERE createdAt > NOW() - INTERVAL 48 HOUR AND level = 'info'
GROUP BY source ORDER BY source LIMIT 50
```

| source | schedule | expected in 48h | normal |
|---|---|---|---|
| `HourlyStatsCronService` | every hour :00 | 48 | |
| `ScraperMetricRollupCronService` | every hour :05 | 48 | `Rolled up 1 hours`; more than 1 = it missed hours |
| `ProcessMetricsCronService` | every 5 min :45 | 1152 (`api:` + `worker:`) | |
| `DailyStatsCronService` | 20:00 | 2 | sent at 20:05–20:08 |
| `CurrencyExchangeRateCronService` | 20:00 | 2 | |
| `DatabaseBackupCronService` | 01:00 | 2 | done at 02:45–02:55; the API load spike at 01–02 is the backup |
| `RetentionCleanupCronService` | 03:30–04:30 | 10 (5 per day) | see below |

`ExclusionRuleMatchCronService` (every minute) and `ActivityCountFlushCronService` log only errors.

Retention, one line per table and day (`Deleted N <table> older than <date>`):

```sql
SELECT createdAt, LEFT(message,120) m FROM SystemLog
WHERE createdAt > NOW() - INTERVAL 7 DAY AND source = 'RetentionCleanupCronService'
ORDER BY id LIMIT 50
```

| table | retention | deleted per day |
|---|---|---|
| activity events (`BusinessLog`) | 30 days | ~5k |
| scraper metrics | 30 days | ~2.4M |
| system logs | 30 days | 0.6k–3k |
| Amazon ad missing routes | 30 days | 1.8M–3M |
| Amazon ad prices | 180 days | 0 until the oldest price is 180 days old (oldest 2026-10-15, first deletes ~2027-04-13) |

A count that drops to 0 for a 30-day table, or a finish time that moves later every day, means the delete fails or
slows down.
