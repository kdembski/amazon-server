import { createApp } from "@/app";
import { createModules } from "@/modules";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { ProcessEventLogger } from "@/shared/system/ProcessEventLogger";

const logger = SystemLogService.getInstance();
const modules = createModules();
const app = createApp(modules);
const port = process.env.PORT || 5001;

const server = app.listen(port, () => {
  logger.info("Server", "Amazon Server is running", {
    port,
    pid: process.pid,
    nodeVersion: process.version,
  });
});
server.keepAliveTimeout = 15 * 1000;
server.on("error", async (error) => {
  await logger.error("Server", `Server failed: ${error}`, { error, port });
  process.exit(1);
});

modules.forEach((module) => module.crons?.forEach((cron) => cron.schedule()));

new ProcessEventLogger(logger).register();
