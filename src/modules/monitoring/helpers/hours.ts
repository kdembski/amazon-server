import _ from "lodash";
import { TimePoint } from "@/modules/monitoring/dtos/StatsDtos";
import { TimeRange } from "@/modules/monitoring/types/time-range.types";

export const HOUR_MS = 3_600_000;

export const floorHour = (date: Date) => new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);

export const toHourIso = (epochSeconds: number) => new Date(epochSeconds * 1000).toISOString();

export const toHourPoints = (rows: { hour: number; value: number }[]): TimePoint[] => {
  return _.sortBy(rows, "hour").map((row) => ({ t: toHourIso(row.hour), value: row.value }));
};

// The range of the same length right before `range`
export const getPreviousRange = ({ from, to }: TimeRange): TimeRange => {
  return { from: new Date(2 * from.getTime() - to.getTime()), to: from };
};
