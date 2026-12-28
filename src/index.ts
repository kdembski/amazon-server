import { createApp } from "@/app";
import { createModules } from "@/modules";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { Shutdown } from "@/shared/system/Shutdown";
import { ProcessEventLogger } from "@/shared/system/ProcessEventLogger";

const KEEP_ALIVE_TIMEOUT_MS = 15 * 1000;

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
server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;
server.on("error", async (error) => {
  await logger.error("Server", `Server failed: ${error}`, { error, port });
  process.exit(1);
});

modules.forEach((module) => module.crons?.().forEach((cron) => cron.schedule()));

const shutdown = new Shutdown(server, modules, logger);
new ProcessEventLogger(logger, () => shutdown.run()).register();
