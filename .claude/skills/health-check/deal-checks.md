# Deal checks

`Q=~/.claude/skills/database/scripts/query.sh; bash $Q "..."`. Replace `48` with the window in hours.

Every finished check is a `BusinessLog` row `type='deal_check_done'`; `data` holds the answer (`verdict`, `cost`,
`sale`, `price`, `estimate`, `quantity`, `unit`, `profit`, `roi`, `queries`, `reasoning`), `offers` (kept by the
valuation, with `quantity`, `match`, `quality` 0-5) and `sources`:

| path | meaning |
|---|---|
| `$.sources.details` | Amazon product details; `null` = the amazon.pl page failed or was missing |
| `$.sources.offers` | every offer the scrapers found (`site`, `name`, `price`, `recentlyBought`, `rating`) |
| `$.sources.filtered` | 1-based numbers in `sources.offers` the filter kept; `null` = filter did not run |
| `$.sources.candidates` | 1-based numbers in `sources.offers` the valuation got; "oferta N" in `reasoning` = `candidates[N-1]` |

Code: `src/modules/marketplaces/amazon/services/AmazonDealCheck*.ts`, prompts in `helpers/deal-check-*.ts`.

## Funnel

```sql
SELECT DATE(createdAt) d, COUNT(*) n,
  SUM(data->>'$.verdict'='NIE') nie, SUM(data->>'$.verdict'='MOŻE') moze, SUM(data->>'$.verdict'='KUPUJ') kupuj,
  SUM(JSON_TYPE(data->'$.sources.details')='NULL') no_details,
  SUM(JSON_LENGTH(data->'$.queries')=0) no_queries,
  SUM(JSON_LENGTH(data->'$.sources.offers')=0) no_offers,
  SUM(JSON_LENGTH(data->'$.offers')=0) none_kept,
  ROUND(AVG(JSON_LENGTH(data->'$.sources.offers'))) avg_offers,
  ROUND(AVG(JSON_LENGTH(data->'$.sources.filtered'))) avg_filtered
FROM BusinessLog WHERE type='deal_check_done' AND createdAt > NOW() - INTERVAL 10 DAY
GROUP BY d ORDER BY d LIMIT 20
```

Baseline 24-26.12.2026 (544 checks): NIE 87%, MOŻE 9%, KUPUJ 4%; `no_details` 29%, `no_queries` 5%, `none_kept` 39%,
`avg_offers` 45 (Allegro 519/544 checks with offers, Ceneo 324, Skąpiec 119). 17-22.12: NIE ~70%, KUPUJ ~15%.
Rows before 20.12 have another format (`avg_offers` 2-6). `filtered` and `candidates` logged since `ee7545e`; before
`8233794` the candidates were the 10 cheapest, since then the first 10 in search order.

Failures of the stages: `SystemLog` sources `AmazonDealCheckAnalyzer` (`returned no answer` + `$.stage`, `retried`,
`skipped the filter`, `without images`), `AmazonDealCheckService` (`failed`), `OnDemandQueue` (`amazon/details failed`
with `$.error` `http_403`/`http_503` = no details; `<site>/search failed`).

## Verdict review

The rows are large (~35 KB each): dump them once and analyse locally with Python.

```bash
bash $Q --raw "SELECT id, createdAt, data FROM BusinessLog WHERE type='deal_check_done'
  AND createdAt > NOW() - INTERVAL 48 HOUR ORDER BY id LIMIT 1000" > <scratchpad>/dc.tsv
```

Read with `PYTHONIOENCODING=utf8`; each line is `id\tcreatedAt\tdata`.

Checks, each on the dump:

1. Wrong NIE: recompute the verdict from the kept offers with `match >= 4` only (price scaled
   `price * (quantity / offer.quantity) ** 0.9`, sale `* (1 - commission/100) - cost`, thresholds in
   `AmazonDealCheckCalculator.getVerdict`); list the NIE that would turn MOŻE/KUPUJ.
2. In those, an offer with 0 `recentlyBought`, no `rating`, a name in capitals and a price 3-4x the Amazon cost is an
   Allegro dropshipper: the estimate rightly outweighs it. A wrong NIE has a matching offer that sells
   (`recentlyBought`, ratings), e.g. Pteranodon JKL78 at 142.74 zł with 17 bought, dropped by the filter.
3. Missed offers: tokens with digits from the title, `details.model` and `queries` (model codes) found in the names of
   `sources.offers` not kept; check whether they were in `candidates`.
4. NIE with `profit >= 20` and `roi < 40`: a threshold decision, report separately.
5. Low estimate: `sale` far below a selling offer; the prompt leans low ("Przy niepewności wybierz niższą cenę").
6. Quantity: KUPUJ with `roi` in thousands usually means the Amazon cost is one piece of a box or display
   (`quantity` > 1 from the title).
7. Queries: empty, or one or two generic words (`pisaki`), or a Polish brand dropped as negligible.
8. Placeholder prices: kept offers above 8x the cost or >= 5000 zł for cheap products.

Verify a sample of 5-10 NIE on the web: price of the product (code or GTIN) in Polish shops, else EU/US price
converted. Most NIE on branded products are right: the Amazon cost is close to the Polish price.
