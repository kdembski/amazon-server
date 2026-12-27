export interface TimeRange {
  from: Date;
  to: Date;
}

// hourly: read from the hourly sums instead of the raw rows
export interface RangePart extends TimeRange {
  hourly: boolean;
}
