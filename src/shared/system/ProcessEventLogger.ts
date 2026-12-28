import { SystemLogService } from "@/shared/logging/services/SystemLogService";

export class ProcessEventLogger {
  private logger;
  private shutdown;

  // shutdown: the work to finish before the process exits on a signal
  constructor(logger = SystemLogService.getInstance(), shutdown?: () => Promise<void>) {
    this.logger = logger;
    this.shutdown = shutdown;
  }

  register() {
    process.on("uncaughtException", (error) => {
      this.logger.error("Process", `Uncaught exception: ${error}`, { error });
    });

    process.on("unhandledRejection", (reason) => {
      this.logger.error("Process", `Unhandled rejection: ${reason}`, { error: reason });
    });

    (["SIGTERM", "SIGINT"] as const).forEach((signal) => {
      process.once(signal, async () => {
        await this.logger.info("Process", `Received ${signal}, shutting down`, {
          signal,
          uptimeS: Math.round(process.uptime()),
        });
        await this.shutdown?.();
        process.exit(0);
      });
    });
  }
}
