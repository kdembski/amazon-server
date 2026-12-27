import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SystemService } from "@/modules/monitoring/services/SystemService";
import { resetSingleton, unitLogger } from "../../../../support/fakes";

const { cpuUsage, memoryUsage, diskUsage } = vi.hoisted(() => ({
  cpuUsage: vi.fn(),
  memoryUsage: vi.fn(),
  diskUsage: vi.fn(),
}));

vi.mock("node-os-utils", () => ({
  OSUtils: class {
    cpu = { usage: cpuUsage };
    memory = { usage: memoryUsage };
    disk = { usageByMountPoint: diskUsage };
  },
}));

const ok = <T>(data: T) => ({ success: true, data });
const failed = (error: Error) => ({ success: false, error });
const gb = (value: number) => ({ toGB: () => value });

describe("SystemService", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetSingleton(SystemService);
    cpuUsage.mockResolvedValue(ok(10));
    memoryUsage.mockResolvedValue(ok(25.4));
    diskUsage.mockResolvedValue(ok({ used: gb(10), total: gb(100), usagePercentage: 10 }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is a singleton", () => {
    expect(SystemService.getInstance()).toBe(SystemService.getInstance());
  });

  it("averages cpu samples", async () => {
    const service = SystemService.getInstance();

    await service.updateCpuUsage();
    cpuUsage.mockResolvedValue(ok(30));
    await service.updateCpuUsage();

    expect(service.getCpuUsage()).toBe(20);
  });

  it("logs only the first of consecutive cpu read failures", async () => {
    const service = SystemService.getInstance();
    const error = new Error("no /proc");
    cpuUsage.mockRejectedValue(error);

    await service.updateCpuUsage();
    await service.updateCpuUsage();
    cpuUsage.mockResolvedValue(ok(10));
    await service.updateCpuUsage();
    cpuUsage.mockRejectedValue(error);
    await service.updateCpuUsage();

    expect(unitLogger().error).toHaveBeenCalledTimes(2);
    expect(unitLogger().error).toHaveBeenCalledWith(
      "SystemService",
      "CPU usage could not be read",
      { error }
    );
    expect(service.getCpuUsage()).toBe(10);
  });

  it("samples cpu every second", async () => {
    const service = SystemService.getInstance();

    await vi.advanceTimersByTimeAsync(1000);

    expect(cpuUsage).toHaveBeenCalledTimes(1);
    expect(service.getCpuUsage()).toBe(10);
  });

  it("returns memory usage as a rounded percentage", async () => {
    await expect(SystemService.getInstance().getMemoryUsage()).resolves.toBe(
      25
    );
  });

  it("maps disk info", async () => {
    await expect(SystemService.getInstance().getDiskSpace()).resolves.toEqual({
      used: "10.0",
      total: "100.0",
      percentage: "10.0",
    });
    expect(diskUsage).toHaveBeenCalledWith("/");
  });

  it("logs a cpu read that reports a failure", async () => {
    const error = new Error("unsupported");
    cpuUsage.mockResolvedValue(failed(error));

    await SystemService.getInstance().updateCpuUsage();

    expect(unitLogger().error).toHaveBeenCalledWith("SystemService", "CPU usage could not be read", { error });
  });

  it("throws when memory usage cannot be read", async () => {
    const error = new Error("unsupported");
    memoryUsage.mockResolvedValue(failed(error));

    await expect(SystemService.getInstance().getMemoryUsage()).rejects.toBe(error);
  });

  it("returns no disk space when the mount point cannot be read", async () => {
    diskUsage.mockResolvedValue(failed(new Error("unsupported")));
    await expect(SystemService.getInstance().getDiskSpace()).resolves.toBeUndefined();

    diskUsage.mockResolvedValue(ok(null));
    await expect(SystemService.getInstance().getDiskSpace()).resolves.toBeUndefined();
  });
});
