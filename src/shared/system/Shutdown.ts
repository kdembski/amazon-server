import { Server } from "node:http";
import { AppModule } from "@/shared/system/types/app-module.types";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

// Both steps end within stop_grace_period of docker-compose.yml
const CLOSE_TIMEOUT_MS = 10_000;
const MODULES_TIMEOUT_MS = 25_000;

// Finishes the running requests, then the work the modules keep in memory
export class Shutdown {
  private server;
  private modules;
  private logger;

  constructor(server: Server, modules: AppModule[], logger = SystemLogService.getInstance()) {
    this.server = server;
    this.modules = modules;
    this.logger = logger;
  }

  async run() {
    await this.runStep("Closing the server", CLOSE_TIMEOUT_MS, this.closeServer());
    await Promise.all(
      this.modules.map((module) => this.runStep("Stopping a module", MODULES_TIMEOUT_MS, module.shutdown?.()))
    );
  }

  private closeServer() {
    return new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private async runStep(name: string, timeoutMs: number, step?: Promise<void>) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs} ms`)), timeoutMs);
    });

    try {
      await Promise.race([step, timeout]);
    } catch (error) {
      await this.logger.error("Shutdown", `${name} failed`, { error });
    } finally {
      clearTimeout(timer);
    }
  }
}
