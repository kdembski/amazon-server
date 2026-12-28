import { SubRouterI } from "@/shared/http/interfaces/SubRouterI";

export interface AppModule {
  routers?: SubRouterI[];
  // creates the crons of the api process (src/index.ts)
  crons?(): { schedule(): void }[];
  // creates the crons of the worker process (src/worker.ts)
  workerCrons?(): { schedule(): void }[];
  // finishes the work kept in the memory of the api process, called once it takes no more requests
  shutdown?(): Promise<void>;
}
