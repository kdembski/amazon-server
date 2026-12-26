# Data and configuration

`Q=~/.claude/skills/database/scripts/query.sh; bash $Q "..."`.

## Storage growth

```sql
SELECT TABLE_NAME, TABLE_ROWS, ROUND(DATA_LENGTH/1024/1024/1024,1) data_gb,
  ROUND(INDEX_LENGTH/1024/1024/1024,1) idx_gb
FROM information_schema.TABLES WHERE TABLE_SCHEMA = 'amazon' ORDER BY DATA_LENGTH DESC LIMIT 15
```

`TABLE_ROWS` is an estimate. Compare with the previous health check. `AmazonAdPrice` grows until its 180-day
retention starts deleting: ~2M prices/h (~48M/day). The readonly user cannot see free disk space; when the tables
grow, tell the user to check the disk on the server.

| table (2026-12-26) | rows | data + index |
|---|---|---|
| `AmazonAdPrice` | 1.9B (since 2026-10-15) | 134 + 48 GB |
| `AmazonAd` | 74M | 22 + 4.5 GB |
| `AmazonAdMissing` | 149M | 9 + 8 GB |
| `ScraperMetric` | 75M | 8 + 7 GB |

## Prices per country

`AmazonAdPrice` takes 5 s per hour of data: query one closed hour, never more than one, and compare it with the same
hour a day earlier (`INTERVAL 25 HOUR` to `24 HOUR`):

```sql
SELECT countryId, COUNT(*) c FROM AmazonAdPrice
WHERE createdAt >= NOW() - INTERVAL 1 HOUR GROUP BY countryId LIMIT 20
```

`countryId` to `tld`: `SELECT countryId, tld, scraped, active FROM AmazonCountry`. Every country with `scraped = 1`
must have prices. Normal per hour: `pl` ~445k, `se` ~275k, `ie` ~260k, `nl` ~240k, `com.be` ~200k, `de`/`it` ~120k,
`co.uk` ~100k, `fr`/`es` ~90k.

Missing routes added in the last day (`AmazonAdMissing`, index on `createdAt`), normal ~3.4M:

```sql
SELECT COUNT(*) FROM AmazonAdMissing WHERE createdAt > NOW() - INTERVAL 1 DAY
```

## Exchange rates

```sql
SELECT s.code src, t.code tgt, r.value, r.updatedAt FROM CurrencyExchangeRate r
JOIN Currency s ON s.id = r.sourceId JOIN Currency t ON t.id = r.targetId LIMIT 10
```

Every rate except `PLN/PLN` updated at the last 20:00. An old rate puts wrong PLN prices into every alert.

## Settings

A missing `Setting` row makes its caller skip its work without an error. Compare the rows with the keys the code reads:

```sql
SELECT `key`, updatedAt FROM Setting ORDER BY `key` LIMIT 60
```

```bash
grep -rhoE 'get\(\s*"[a-zA-Z.]+"' src --include=*.ts | sort -u
```

A key in the code without a row means a feature is off; a row without a key in the code is left over.

## Discord

`DiscordChannel` rows hold the webhooks. Failed sends are `error` logs of the Discord services (logs-metrics.md); the
send counts are the `*_sent` rows of `BusinessLog`.
