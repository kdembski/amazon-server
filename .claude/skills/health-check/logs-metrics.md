# Logs and metrics

## SystemLog

Errors and warnings by source and message:

```sql
SELECT level, source, LEFT(message,140) m, COUNT(*) c, MIN(createdAt) first, MAX(createdAt) last
FROM SystemLog WHERE createdAt > NOW() - INTERVAL 48 HOUR AND level IN ('error','warn')
GROUP BY level, source, m ORDER BY c DESC LIMIT 40
```

Then read `context` (JSON) of the top groups, `LIMIT 2`; the stack is long, extract fields with `JSON_EXTRACT`.

| source | what to read |
|---|---|
| `OnDemandQueue` | `$.error` (`http_403`, `http_503`, `blocked`) and `$.input`; group per hour, the rate matters, not single failures |
| `AmazonAdPriceService` | `$.failedAdIds`, `$.error.code`; `P2020` = price above `Decimal(9,2)`, a scraper parse error |
| `AmazonAdService` | `Skipped N invalid ...`: the scraper sent ads or results of a wrong shape, read `$.ads` or `$.skipped`; a parser error |
| `ResponseErrorService` | message holds the Prisma code: `P2034` = deadlock (`1213`), check which cron runs at the same second |
| `*DiscordService` | failed sends; webhooks in `DiscordChannel` |
| `Shutdown` | the api process stopped before its requests, anomaly checks or activity counts were done, so alerts or counts of that moment are lost |
| `CountryOutlierManager` | `No PLN exchange rate for X`: its prices are left out of the country outlier check; compare with data-config.md |
| `RequestLogMiddleware` | slow requests (`took N ms`); cluster by time, compare with the API spikes below |

Process load, logged every 5 min as `api: CPU 19%, event loop p99 56 ms, max 160 ms, heap 107 MB` (and `worker:`):

```sql
SELECT DATE_FORMAT(createdAt,'%m-%d %H') h,
  ROUND(AVG(CAST(REGEXP_SUBSTR(message,'(?<=CPU )[0-9]+') AS UNSIGNED))) cpu,
  ROUND(AVG(CAST(REGEXP_SUBSTR(message,'(?<=p99 )[0-9.]+') AS DECIMAL(8,1)))) p99,
  MAX(CAST(REGEXP_SUBSTR(message,'(?<=max )[0-9.]+') AS DECIMAL(8,1))) mx,
  ROUND(AVG(CAST(REGEXP_SUBSTR(message,'(?<=heap )[0-9]+') AS UNSIGNED))) heap
FROM SystemLog WHERE createdAt > NOW() - INTERVAL 48 HOUR
  AND source='ProcessMetricsCronService' AND message LIKE 'api:%'
GROUP BY h ORDER BY h LIMIT 60
```

A heap that grows hour after hour is a leak; the spike at 01-02 is the database backup (crons.md).

## Scraper metrics

Use `ScraperMetricHourly` (hourly sums, `periodStart` = UTC hour) for ranges; `ScraperMetric` only for the current
hour. Metrics: `requests`, `responses`, `items`, `item_attempts`, `connections`, `bytes_in`, `bytes_out`.

Throughput per scraper and day:

```sql
SELECT scraper, DATE(periodStart) d,
  ROUND(SUM(CASE WHEN metric='requests' THEN value END)/COUNT(DISTINCT HOUR(periodStart))) req_h,
  ROUND(SUM(CASE WHEN metric='items' THEN value END)/COUNT(DISTINCT HOUR(periodStart))) items_h
FROM ScraperMetricHourly WHERE periodStart > NOW() - INTERVAL 10 DAY
GROUP BY scraper, d ORDER BY scraper, d LIMIT 200
```

`responses.outcome` (from `../amazon-scraper/src/sites/amazon/AmazonPageReader.ts`):

| outcome | meaning |
|---|---|
| `data` | page with a price |
| `no_data` | valid page without a price |
| `captcha` | captcha page |
| `invalid` | 200 without the expected structure: `twister` no buybox or `#priceNotAvailable`, `aod` no `#aod-container` |
| `empty` | empty body |
| `parse_error` | parser threw |

Outcome shares per hour (switch the grouping to `DATE(periodStart)` for the baseline, to `country` for scope):

```sql
SELECT DATE_FORMAT(periodStart,'%m-%d %H') h,
  ROUND(SUM(CASE WHEN outcome='data' THEN value END)/SUM(value)*100,1) data_pct,
  ROUND(SUM(CASE WHEN outcome='captcha' THEN value END)/SUM(value)*100,2) captcha_pct,
  ROUND(SUM(CASE WHEN outcome='invalid' THEN value END)/SUM(value)*100,2) invalid_pct,
  ROUND(SUM(CASE WHEN outcome='no_data' THEN value END)/SUM(value)*100,2) no_data_pct
FROM ScraperMetricHourly WHERE periodStart > NOW() - INTERVAL 48 HOUR
  AND metric='responses' AND scraper LIKE '%pdp%'
GROUP BY h ORDER BY h LIMIT 60
```

Country attributes to split by:

```sql
SELECT a.tld, r.pdpSource, r.proxyType FROM AmazonCountryRoute r
JOIN AmazonCountry a ON a.countryId = r.countryId ORDER BY a.tld LIMIT 30
```

Limits: `SELECT * FROM ScraperConfig`; `requests/h` near `rps * 3600` means the scraper runs at its cap.

## Business and freshness

Events per day (`ad_scraped` is too large, leave it out):

```sql
SELECT DATE(createdAt) d, type, COUNT(*) c FROM BusinessLog
WHERE createdAt > NOW() - INTERVAL 10 DAY AND type <> 'ad_scraped'
GROUP BY d, type ORDER BY type, d LIMIT 80
```

`ad_created` far below `ad_deleted` on a day means the PLP scraper was down.

Freshness: `AmazonAd` is large; only use the index `(excluded, scrapedAt)`, one condition per query, never
`GROUP BY excluded`:

```sql
SELECT MIN(scrapedAt) FROM AmazonAd WHERE excluded = 0
SELECT COUNT(*) FROM AmazonAd WHERE excluded = 0 AND scrapedAt < NOW() - INTERVAL 48 HOUR
```
