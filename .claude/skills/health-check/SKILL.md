---
name: health-check
description: Use when asked to analyse or review the state of production - logs, errors, warnings, scraper metrics, throughput, captcha or block rates, process load, alerts sent, deal checks (verdicts, offers, valuation), crons, backups, retention, database size, exchange rates, settings - over a time window (e.g. "last 48h"), to find anything worrying or negative trends, or to explain a drop or spike.
---

# Health check

Read-only: change no code or data, offer fixes separately. Queries go through the skill `database`, one at a time:
`Q=~/.claude/skills/database/scripts/query.sh; bash $Q "..."`. Times in UTC.

## Areas

Go through each area that the question covers; each has its own file with queries and known baselines:

1. Logs and metrics: [logs-metrics.md](logs-metrics.md)
2. Deal checks (verdicts, offers, valuation): [deal-checks.md](deal-checks.md)
3. Crons (runs, backup, retention): [crons.md](crons.md)
4. Data and configuration (storage growth, prices per country, exchange rates, settings): [data-config.md](data-config.md)

## Method

1. Window: the one asked for, default 48h (replace `48` in the queries). Baseline: the same metrics over 10 days, per
   day. A trend is a difference from the baseline, not from the start of the window.
2. Aggregate first (`GROUP BY` per hour or day, `COUNT`, `SUM`), list rows only for groups that stand out.
3. For every deviation find its start hour, then look for what changed at that hour: `ScraperConfig.updatedAt`,
   `AmazonCountryRoute`, `Setting`, info logs, deploys (`git log` in `amazon-server` and `../amazon-scraper`).
4. Split a deviation by its dimensions (scraper, country, outcome, source, stage), then by attributes of the group (e.g.
   `pdpSource` of the country route) until one value explains it.
5. Meaning of a scraper metric or outcome: read the code in `../amazon-scraper/src` (`grep` the outcome name).

## Answer

In the user's language:

1. Worrying: each finding with numbers, start time, scope (scrapers, countries) and the likely cause, marked as a
   guess when the data does not prove it.
2. Errors: grouped by source, count, first/last time, consequence.
3. OK: one line per area that is fine.
4. Last line: what was not checked or what the data cannot answer.
