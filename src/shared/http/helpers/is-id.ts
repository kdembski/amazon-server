const MAX_ID = 2_147_483_647;

// A positive integer that fits an INT column
export const isId = (value: unknown): value is number => {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_ID;
};
