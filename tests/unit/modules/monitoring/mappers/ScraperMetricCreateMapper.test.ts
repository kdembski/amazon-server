import { describe, expect, it } from "vitest";
import { ScraperMetricCreateMapper } from "@/modules/monitoring/mappers/ScraperMetricCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("ScraperMetricCreateMapper", () => {
  it("maps every metric to a row and fills missing labels with null", () => {
    const rows = new ScraperMetricCreateMapper().toCreateInputs("amazon-pdp", {
      site: "amazon",
      type: "pdp",
      periodStart: "2026-10-18T10:00:00.000Z",
      metrics: [
        { metric: "requests", country: "de", outcome: "ok", value: 120 },
        { metric: "bytes_in", value: 1843200 },
      ],
    });

    const base = {
      scraper: "amazon-pdp",
      site: "amazon",
      type: "pdp",
      periodStart: new Date("2026-10-18T10:00:00.000Z"),
      createdAt: FIXED_DATE,
    };
    expect(rows).toStrictEqual([
      { ...base, metric: "requests", country: "de", outcome: "ok", value: 120 },
      { ...base, metric: "bytes_in", country: null, outcome: null, value: 1843200 },
    ]);
  });
});
