import { randomUUID } from "node:crypto";
import { Site } from "@prisma/client";
import { OnDemandRequestDto, OnDemandResultDto } from "@/modules/on-demand/dtos/OnDemandDtos";
import { OnDemandType } from "@/modules/on-demand/types/on-demand-type.types";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";

export const ON_DEMAND_TIMEOUT_MS = 30_000;

interface Waiting {
  key: string;
  input: unknown;
  resolve: (output: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface Queued {
  id: string;
  input: unknown;
  expiresAt: number;
}

// Requests for the scrapers' on-demand processes, kept in memory of the api process; each resolves with the
// scraper's output, or null when it failed or no scraper answered in time.
export class OnDemandQueue {
  private static instance: OnDemandQueue;
  private queued = new Map<string, Queued[]>();
  private waiting = new Map<string, Waiting>();
  private logger;

  constructor(logger = SystemLogService.getInstance()) {
    this.logger = logger;
  }

  public static getInstance(): OnDemandQueue {
    if (!OnDemandQueue.instance) {
      OnDemandQueue.instance = new OnDemandQueue();
    }

    return OnDemandQueue.instance;
  }

  request<T>(site: Site, type: OnDemandType, input: unknown): Promise<T | null> {
    const key = `${site}/${type}`;
    const id = randomUUID();

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.forget(key, id);
        this.logger.warn("OnDemandQueue", `On-demand ${key} timed out`, { id, input });
        resolve(null);
      }, ON_DEMAND_TIMEOUT_MS);
      this.waiting.set(id, { key, input, resolve: (output) => resolve(output as T | null), timer });
      const expiresAt = Date.now() + ON_DEMAND_TIMEOUT_MS;
      this.queued.set(key, [...(this.queued.get(key) ?? []), { id, input, expiresAt }]);
    });
  }

  getForScraping(site: Site, type: OnDemandType, batchSize: number): OnDemandRequestDto[] {
    const requests = this.queued.get(`${site}/${type}`) ?? [];

    return requests
      .splice(0, batchSize)
      .map(({ id, input, expiresAt }) => ({ id, input, timeoutMs: expiresAt - Date.now() }));
  }

  applyResults(site: Site, type: OnDemandType, results: OnDemandResultDto[]) {
    let applied = 0;
    for (const result of results) {
      const waiting = this.waiting.get(result.id);
      if (!waiting) continue;

      this.forget(waiting.key, result.id);
      clearTimeout(waiting.timer);
      applied++;
      if (result.status === "ok") {
        waiting.resolve(result.output);
        continue;
      }

      this.logger.warn("OnDemandQueue", `On-demand ${site}/${type} failed`, {
        id: result.id,
        error: result.error,
        input: waiting.input,
      });
      waiting.resolve(null);
    }

    return applied;
  }

  private forget(key: string, id: string) {
    this.waiting.delete(id);
    this.queued.set(key, this.queued.get(key)!.filter((request) => request.id !== id));
  }
}
