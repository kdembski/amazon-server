import { createModules } from "@/modules";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { ProcessEventLogger } from "@/shared/system/ProcessEventLogger";

const logger = SystemLogService.getInstance();

createModules().forEach((module) => module.workerCrons?.().forEach((cron) => cron.schedule()));

logger.info("Worker", "Amazon Worker is running", {
  pid: process.pid,
  nodeVersion: process.version,
});

new ProcessEventLogger(logger).register();
