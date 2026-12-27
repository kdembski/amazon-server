# Crons

A cron that stops running logs nothing, so check that each expected info log is there:

```sql
SELECT source, COUNT(*) c, MAX(createdAt) last FROM SystemLog
WHERE createdAt > NOW() - INTERVAL 48 HOUR AND level = 'info'
GROUP BY source ORDER BY source LIMIT 50
```

| source | schedule | per day | normal |
|---|---|---|---|
| `HourlyStatsCronService` | every hour :00 | 24 | |
| `ScraperMetricRollupCronService` | every hour :05 | 24 | `Rolled up 1 hours`; more than 1 = it missed hours |
| `ProcessMetricsCronService` | every 5 min :45 | 576 (`api:` + `worker:`) | |
| `DailyStatsCronService` | 20:00 | 1 | |
| `CurrencyExchangeRateCronService` | 20:00 | 1 | |
| `DatabaseBackupCronService` | 01:00 | 1 | |
| `RetentionCleanupCronService` | 03:30–04:30 | 5 | see below |

`ExclusionRuleMatchCronService` (every minute) and `ActivityCountFlushCronService` log only errors.

Retention, one line per table and day (`Deleted N <table> older than <date>`):

```sql
SELECT createdAt, LEFT(message,120) m FROM SystemLog
WHERE createdAt > NOW() - INTERVAL 10 DAY AND source = 'RetentionCleanupCronService'
ORDER BY id LIMIT 50
```

Retention: 30 days for activity events, scraper metrics, system logs and Amazon ad missing routes; 180 days for
Amazon ad prices (0 deleted until the oldest price is 180 days old).

A count that drops to 0 for a 30-day table, or a finish time that moves later every day, means the delete fails or
slows down.
