import { afterEach, describe, expect, it, vi } from "vitest";
import { ProcessEventLogger } from "@/shared/system/ProcessEventLogger";
import { deferred, fakeSystemLogService } from "@tests/support/fakes";

const setup = (shutdown?: () => Promise<void>) => {
  const handlers: Record<string, (value?: unknown) => Promise<void> | void> = {};
  vi.spyOn(process, "on").mockImplementation(((event: string, handler: () => void) => {
    handlers[event] = handler;
    return process;
  }) as typeof process.on);
  vi.spyOn(process, "once").mockImplementation(((event: string, handler: () => void) => {
    handlers[event] = handler;
    return process;
  }) as typeof process.once);
  const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as typeof process.exit);
  const log = fakeSystemLogService();
  new ProcessEventLogger(log.service, shutdown).register();
  return { handlers, exit, log };
};

describe("ProcessEventLogger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs uncaught exceptions and unhandled rejections", () => {
    const { handlers, log } = setup();
    const error = new Error("boom");

    handlers.uncaughtException(error);
    handlers.unhandledRejection("nope");

    expect(log.error).toHaveBeenCalledWith("Process", "Uncaught exception: Error: boom", { error });
    expect(log.error).toHaveBeenCalledWith("Process", "Unhandled rejection: nope", { error: "nope" });
  });

  it.each(["SIGTERM", "SIGINT"])("logs %s and exits with 0", async (signal) => {
    const { handlers, exit, log } = setup();

    await handlers[signal]();

    expect(log.info).toHaveBeenCalledWith("Process", `Received ${signal}, shutting down`, {
      signal,
      uptimeS: expect.any(Number),
    });
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("exits only after the shutdown is done", async () => {
    const work = deferred<void>();
    const { handlers, exit } = setup(() => work.promise);

    const handled = handlers.SIGTERM();
    await new Promise((resolve) => setImmediate(resolve));
    expect(exit).not.toHaveBeenCalled();

    work.resolve();
    await handled;
    expect(exit).toHaveBeenCalledWith(0);
  });
});
