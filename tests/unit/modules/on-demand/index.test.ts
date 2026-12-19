import { describe, expect, it } from "vitest";
import { createOnDemandModule } from "@/modules/on-demand";

describe("createOnDemandModule", () => {
  it("mounts the Amazon details, Ceneo, Skąpiec and Allegro search routers without crons", () => {
    const module = createOnDemandModule();

    expect(module.routers!.map((router) => router.path)).toEqual([
      "/amazon/details",
      "/ceneo/search",
      "/skapiec/search",
      "/allegro/search",
    ]);
    expect(module.crons).toBeUndefined();
    expect(module.workerCrons).toBeUndefined();
  });
});
