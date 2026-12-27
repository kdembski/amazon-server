import { FIXED_DATE } from "@tests/support/factories";

export const minute = (n: number) => new Date(FIXED_DATE.getTime() + n * 60_000);
export const day = (n: number) => new Date(FIXED_DATE.getTime() + n * 86_400_000);
export const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000);
