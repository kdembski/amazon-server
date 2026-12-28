import { afterEach, describe, expect, it, vi } from "vitest";
import { TimedCache } from "@/shared/common/utils/TimedCache";
import { deferred } from "@tests/support/fakes";

describe("TimedCache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("loads again once the value is older than the TTL", async () => {
    vi.useFakeTimers();
    const cache = new TimedCache<number>(1000);
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);

    expect(await cache.get(load)).toBe(1);
    vi.advanceTimersByTime(999);
    expect(await cache.get(load)).toBe(1);
    vi.advanceTimersByTime(1);
    expect(await cache.get(load)).toBe(2);
    expect(cache.getLast()).toBe(2);
  });

  it("shares one load between concurrent readers", async () => {
    const cache = new TimedCache<number>(1000);
    const load = vi.fn().mockResolvedValue(1);

    expect(await Promise.all([cache.get(load), cache.get(load), cache.get(load)])).toEqual([1, 1, 1]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not keep a value whose load started before invalidate", async () => {
    const cache = new TimedCache<string>(1000);
    const before = deferred<string>();
    const load = vi.fn().mockReturnValueOnce(before.promise).mockResolvedValue("new");

    const early = cache.get(load);
    cache.invalidate();
    const late = await cache.get(load);
    before.resolve("old");

    expect(late).toBe("new");
    expect(await early).toBe("new");
    expect(cache.getLast()).toBe("new");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("rejects every reader of a failed load and loads again for the next one", async () => {
    const cache = new TimedCache<number>(1000);
    const load = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(1);

    const results = await Promise.allSettled([cache.get(load), cache.get(load)]);

    expect(results.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
    expect(await cache.get(load)).toBe(1);
  });

  it("keeps the running load when an invalidated one fails", async () => {
    const cache = new TimedCache<number>(1000);
    const [before, after] = [deferred<number>(), deferred<number>()];
    const load = vi.fn().mockReturnValueOnce(before.promise).mockReturnValueOnce(after.promise);

    const early = cache.get(load).catch(() => "failed");
    cache.invalidate();
    const late = cache.get(load);
    before.reject(new Error("down"));
    expect(await early).toBe("failed");
    const joined = cache.get(load);
    after.resolve(2);

    expect(await Promise.all([late, joined])).toEqual([2, 2]);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
