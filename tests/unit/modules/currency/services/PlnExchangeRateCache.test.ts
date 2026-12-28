import { afterEach, describe, expect, it } from "vitest";
import { PlnExchangeRateCache } from "@/modules/currency/services/PlnExchangeRateCache";
import { resetSingleton } from "@tests/support/fakes";

describe("PlnExchangeRateCache", () => {
  afterEach(() => resetSingleton(PlnExchangeRateCache));

  it("returns the same instance and starts empty", () => {
    const cache = PlnExchangeRateCache.getInstance();

    expect(PlnExchangeRateCache.getInstance()).toBe(cache);
    expect(cache.rates.getLast()).toBeUndefined();
  });
});
