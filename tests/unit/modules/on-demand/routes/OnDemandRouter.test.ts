import { describe, expect, it, vi } from "vitest";
import { OnDemandRouter } from "@/modules/on-demand/routes/OnDemandRouter";
import { OnDemandController } from "@/modules/on-demand/controllers/OnDemandController";
import { fakeRouter, routeTable } from "@tests/support/fakes";

describe("OnDemandRouter", () => {
  it("is mounted at /<site>/<type> and registers the claim and batch routes", () => {
    const controller = { getForScraping: vi.fn(), applyBatch: vi.fn() };
    const { router, calls } = fakeRouter();
    const onDemandRouter = new OnDemandRouter(
      "skapiec",
      "search",
      controller as unknown as OnDemandController,
      router
    );

    expect(onDemandRouter.path).toBe("/skapiec/search");
    expect(onDemandRouter.build().router).toBe(router);
    expect(routeTable(calls)).toEqual([
      ["post", "/claim"],
      ["post", "/batch"],
    ]);

    (calls[0].handler as Function)("req", "res");
    (calls[1].handler as Function)("req", "res");
    expect(controller.getForScraping).toHaveBeenCalledWith("req", "res");
    expect(controller.applyBatch).toHaveBeenCalledWith("req", "res");
  });

  it("builds its own controller and router by default", () => {
    expect(new OnDemandRouter("amazon", "details").build().router).toBeDefined();
  });
});
