import { Site } from "@prisma/client";
import {
  ScraperMetricDto,
  ScraperMetricsDto,
} from "@/modules/monitoring/dtos/ScraperMetricDtos";
import { ScraperBreakdownKey } from "@/modules/monitoring/types/scraper-breakdown-key.types";
import { HttpError } from "@/shared/http/HttpError";

const MAX_METRICS = 1000;
const MAX_NAME_LENGTH = 63;
const MAX_TYPE_LENGTH = 15;
const MAX_COUNTRY_LENGTH = 7;
const MAX_OUTCOME_LENGTH = 31;
const BREAKDOWN_KEYS: unknown[] = ["country", "type"];
const MIN_PERIOD_START = "1970-01-01T00:00:01.000Z";
const MAX_PERIOD_START = "2038-01-19T03:14:07.000Z";

export class ScraperMetricValidator {
  validateName(name: string) {
    return this.requireString(name, "scraper name", 1, MAX_NAME_LENGTH);
  }

  validateBreakdownKey(value: unknown): ScraperBreakdownKey {
    if (!BREAKDOWN_KEYS.includes(value)) {
      throw new HttpError(400, `by must be one of: ${BREAKDOWN_KEYS.join(", ")}`);
    }
    return value as ScraperBreakdownKey;
  }

  validateMetrics(body: unknown): ScraperMetricsDto {
    if (!this.isRecord(body)) {
      throw new HttpError(400, "body must be an object");
    }
    const { site, type, periodStart, metrics } = body;
    if (!this.isSite(site)) {
      throw new HttpError(400, `site must be one of: ${Object.values(Site).join(", ")}`);
    }
    if (!this.isValidPeriodStart(periodStart)) {
      throw new HttpError(
        400,
        `periodStart must be an ISO 8601 UTC timestamp between ${MIN_PERIOD_START} and ${MAX_PERIOD_START}`
      );
    }
    if (!Array.isArray(metrics) || metrics.length > MAX_METRICS) {
      throw new HttpError(400, `metrics must be an array of at most ${MAX_METRICS} items`);
    }

    return {
      site,
      type: this.requireString(type, "type", 1, MAX_TYPE_LENGTH),
      periodStart,
      metrics: metrics.map((item) => this.validateMetric(item)),
    };
  }

  private validateMetric(item: unknown): ScraperMetricDto {
    if (!this.isRecord(item)) {
      throw new HttpError(400, "metrics must contain objects");
    }
    if (typeof item.value !== "number" || !Number.isFinite(item.value) || item.value < 0) {
      throw new HttpError(400, "value must be a finite number >= 0");
    }
    return {
      metric: this.requireString(item.metric, "metric", 1, MAX_NAME_LENGTH),
      country: this.optionalString(item.country, "country", MAX_COUNTRY_LENGTH),
      outcome: this.optionalString(item.outcome, "outcome", MAX_OUTCOME_LENGTH),
      value: item.value,
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }

  private requireString(value: unknown, field: string, min: number, max: number) {
    if (typeof value !== "string" || value.length < min || value.length > max) {
      throw new HttpError(400, `${field} must be a string of ${min}-${max} characters`);
    }

    return value;
  }

  private optionalString(value: unknown, field: string, max: number) {
    return value === undefined ? undefined : this.requireString(value, field, 0, max);
  }

  private isSite(value: unknown): value is Site {
    return Object.values<unknown>(Site).includes(value);
  }

  private isValidPeriodStart(value: unknown): value is string {
    if (typeof value !== "string") return false;
    const time = Date.parse(value);
    return (
      !Number.isNaN(time) &&
      new Date(time).toISOString() === value &&
      time >= Date.parse(MIN_PERIOD_START) &&
      time <= Date.parse(MAX_PERIOD_START)
    );
  }
}
