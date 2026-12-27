import { Site } from "@prisma/client";
import { Request, Router } from "express";
import { OnDemandController } from "@/modules/on-demand/controllers/OnDemandController";
import { OnDemandType } from "@/modules/on-demand/types/on-demand-type.types";
import { SubRouterI } from "@/shared/http/interfaces/SubRouterI";

export class OnDemandRouter implements SubRouterI {
  private controller;
  readonly router;
  readonly path;

  constructor(
    site: Site,
    type: OnDemandType,
    controller = new OnDemandController(site, type),
    router = Router()
  ) {
    this.controller = controller;
    this.router = router;
    this.path = `/${site}/${type}`;
  }

  build() {
    this.router.get("/scrap", (req: Request<{}, {}, {}, { batchSize: string }>, res) => {
      this.controller.getForScraping(req, res);
    });
    this.router.post("/batch", (req, res) => this.controller.applyBatch(req, res));

    return this;
  }
}
