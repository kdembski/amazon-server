import { HttpError } from "@/shared/http/HttpError";

const DEFAULT_BATCH_SIZE = 50;
const MAX_BATCH_SIZE = 1000;

// A larger size is lowered to the maximum
export function getBatchSize(value: unknown) {
  if (value === undefined) return DEFAULT_BATCH_SIZE;
  if (typeof value !== "string" || !/^\d+$/.test(value) || Number(value) < 1) {
    throw new HttpError(400, `batchSize ${JSON.stringify(value)} must be a positive integer`);
  }

  return Math.min(Number(value), MAX_BATCH_SIZE);
}
