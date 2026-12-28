import { describe, expect, it } from "vitest";
import { ScraperMetricValidator } from "@/modules/monitoring/validators/ScraperMetricValidator";
import { HttpError } from "@/shared/http/HttpError";

const validator = new ScraperMetricValidator();

const valid = () => ({
  site: "amazon",
  type: "pdp",
  periodStart: "2026-10-18T10:00:00.000Z",
  metrics: [
    { metric: "requests", country: "de", outcome: "ok", value: 120 },
    { metric: "bytes_in", value: 1843200 },
  ],
});

const withMetric = (metric: Record<string, unknown>) => ({
  ...valid(),
  metrics: [{ metric: "requests", value: 1, ...metric }],
});

describe("ScraperMetricValidator.validateMetrics", () => {
  it("returns the dto for a valid body", () => {
    expect(validator.validateMetrics(valid())).toEqual(valid());
  });

  it.each(["1970-01-01T00:00:01.000Z", "2038-01-19T03:14:07.000Z"])(
    "accepts periodStart %s at the TIMESTAMP range edge",
    (periodStart) => {
      expect(validator.validateMetrics({ ...valid(), periodStart }).periodStart).toBe(
        periodStart
      );
    }
  );

  it("names the periodStart limits", () => {
    expect(() => validator.validateMetrics({ ...valid(), periodStart: "yesterday" })).toThrow(
      "periodStart must be an ISO 8601 UTC timestamp between 1970-01-01T00:00:01.000Z and 2038-01-19T03:14:07.000Z"
    );
  });

  it("accepts site ceneo and skapiec", () => {
    expect(validator.validateMetrics({ ...valid(), site: "ceneo", type: "search" })).toMatchObject({ site: "ceneo", type: "search" });
    expect(validator.validateMetrics({ ...valid(), site: "skapiec" }).site).toBe("skapiec");
  });

  it("rejects the old marketplace and flow fields", () => {
    const { site: _site, type: _type, ...rest } = valid();

    expect(() => validator.validateMetrics({ ...rest, marketplace: "amazon", flow: "pdp" })).toThrow(
      "site must be one of: amazon, ceneo, skapiec, allegro"
    );
  });

  it("names the sites when the site is unknown", () => {
    expect(() => validator.validateMetrics({ ...valid(), site: "olx" })).toThrow(
      "site must be one of: amazon, ceneo, skapiec, allegro"
    );
  });

  it("accepts an empty metrics array", () => {
    const body = { ...valid(), metrics: [] };

    expect(validator.validateMetrics(body).metrics).toEqual([]);
  });

  it("accepts the maximum lengths and 1000 metrics", () => {
    const body = {
      ...valid(),
      type: "f".repeat(15),
      metrics: Array.from({ length: 1000 }, () => ({
        metric: "m".repeat(63),
        country: "c".repeat(7),
        outcome: "o".repeat(31),
        value: 0,
      })),
    };

    expect(validator.validateMetrics(body).metrics).toHaveLength(1000);
  });

  it.each([
    ["null body", null],
    ["missing metrics", { ...valid(), metrics: undefined }],
    ["non-array metrics", { ...valid(), metrics: {} }],
    [
      "1001 metrics",
      { ...valid(), metrics: Array(1001).fill({ metric: "m", value: 1 }) },
    ],
    ["null metric item", { ...valid(), metrics: [null] }],
    ["empty site", { ...valid(), site: "" }],
    ["unknown site", { ...valid(), site: "zalando" }],
    ["non-string site", { ...valid(), site: 1 }],
    ["empty type", { ...valid(), type: "" }],
    ["16 char type", { ...valid(), type: "f".repeat(16) }],
    ["invalid periodStart", { ...valid(), periodStart: "yesterday" }],
    ["non-string periodStart", { ...valid(), periodStart: 5 }],
    ["numeric string periodStart", { ...valid(), periodStart: "5" }],
    ["non-ISO periodStart", { ...valid(), periodStart: "Oct 18 2026" }],
    ["date-only periodStart", { ...valid(), periodStart: "2026-10-18" }],
    [
      "periodStart before TIMESTAMP range",
      { ...valid(), periodStart: "1969-12-31T23:59:59.000Z" },
    ],
    [
      "periodStart after TIMESTAMP range",
      { ...valid(), periodStart: "2040-01-01T00:00:00.000Z" },
    ],
    ["empty metric", withMetric({ metric: "" })],
    ["64 char metric", withMetric({ metric: "m".repeat(64) })],
    ["8 char country", withMetric({ country: "c".repeat(8) })],
    ["non-string country", withMetric({ country: 1 })],
    ["32 char outcome", withMetric({ outcome: "o".repeat(32) })],
    ["non-string outcome", withMetric({ outcome: 1 })],
    ["string value", withMetric({ value: "12" })],
    ["NaN value", withMetric({ value: NaN })],
    ["Infinity value", withMetric({ value: Infinity })],
    ["negative value", withMetric({ value: -1 })],
  ])("throws a 400 HttpError for %s", (_name, body) => {
    expect(() => validator.validateMetrics(body)).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("ScraperMetricValidator.validateName", () => {
  it.each(["a", "n".repeat(63)])("accepts %s", (name) => {
    expect(validator.validateName(name)).toBe(name);
  });

  it.each(["", "n".repeat(64)])("rejects %j with a 400 error", (name) => {
    expect(() => validator.validateName(name)).toThrow(
      new HttpError(400, "scraper name must be a string of 1-63 characters")
    );
  });
});

describe("ScraperMetricValidator.validateBreakdownKey", () => {
  it.each(["country", "type"])("accepts %s", (key) => {
    expect(validator.validateBreakdownKey(key)).toBe(key);
  });

  it.each([undefined, "", "scraper", "flow", ["country"]])("rejects %j with a 400 error", (value) => {
    expect(() => validator.validateBreakdownKey(value)).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("names the keys when the key is unknown", () => {
    expect(() => validator.validateBreakdownKey("flow")).toThrow("by must be one of: country, type");
  });
});
