import { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Shutdown } from "@/shared/system/Shutdown";
import { AppModule } from "@/shared/system/types/app-module.types";
import { fakeSystemLogService } from "@tests/support/fakes";

const setup = (modules: AppModule[], close = vi.fn((done: () => void) => done())) => {
  const logger = fakeSystemLogService();
  return { shutdown: new Shutdown({ close } as unknown as Server, modules, logger.service), logger };
};

describe("Shutdown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stops the modules after the server has closed", async () => {
    let done!: () => void;
    const stop = vi.fn().mockResolvedValue(undefined);
    const { shutdown, logger } = setup([{ shutdown: stop }, {}], vi.fn((callback) => void (done = callback)));

    const running = shutdown.run();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(stop).not.toHaveBeenCalled();

    done();
    await running;
    expect(stop).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops the modules anyway when a request keeps the server open for 10 s", async () => {
    const stop = vi.fn().mockResolvedValue(undefined);
    const { shutdown, logger } = setup([{ shutdown: stop }], vi.fn());

    const running = shutdown.run();
    await vi.advanceTimersByTimeAsync(10_000);
    await running;

    expect(stop).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith("Shutdown", "Closing the server failed", {
      error: new Error("Timed out after 10000 ms"),
    });
  });

  it("logs a module that fails or takes over 25 s and still stops the others", async () => {
    const error = new Error("db down");
    const stop = vi.fn().mockResolvedValue(undefined);
    const { shutdown, logger } = setup([
      { shutdown: () => Promise.reject(error) },
      { shutdown: () => new Promise(() => undefined) },
      { shutdown: stop },
    ]);

    const running = shutdown.run();
    await vi.advanceTimersByTimeAsync(25_000);
    await running;

    expect(stop).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls.map(([, , context]) => context.error)).toEqual([
      error,
      new Error("Timed out after 25000 ms"),
    ]);
  });
});
