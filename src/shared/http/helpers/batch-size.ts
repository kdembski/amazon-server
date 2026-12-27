const DEFAULT_BATCH_SIZE = 50;

export function getBatchSize(value: string) {
  return parseInt(value) || DEFAULT_BATCH_SIZE;
}
