import { afterEach, beforeEach, vi } from "vitest";
import { FIXED_DATE } from "@tests/support/factories";

/** Every test of the calling file or describe runs at FIXED_DATE. */
export const useFixedTime = () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);
  });

  afterEach(() => {
    vi.useRealTimers();
  });
};
