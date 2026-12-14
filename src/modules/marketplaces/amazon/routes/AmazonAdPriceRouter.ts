import { AmazonAdPriceController } from "@/modules/marketplaces/amazon/controllers/AmazonAdPriceController";
import { SubRouterI } from "@/shared/http/interfaces/SubRouterI";
import { CreatableRouter } from "@/shared/crud/routes/CreatableRouter";
import { Router } from "express";

export class AmazonAdPriceRouter implements SubRouterI {
  private creatable;
  private _router;
  readonly path = "/amazon/ads/prices";

  constructor(
    controller = new AmazonAdPriceController(),
    creatable = new CreatableRouter(controller.creatable),
    router = Router()
  ) {
    this.creatable = creatable;
    this._router = router;
  }

  build() {
    this.router.use(this.creatable.build().router);

    return this;
  }

  get router() {
    return this._router;
  }
}
