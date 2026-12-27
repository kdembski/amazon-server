import { UpdatableControllerI } from "@/shared/crud/interfaces/UpdatableControllerI";
import { Router } from "express";

export class UpdatableRouter<UpdateInput> {
  private controller;
  readonly router;

  constructor(
    controller: UpdatableControllerI<UpdateInput>,
    router = Router()
  ) {
    this.controller = controller;
    this.router = router;
  }

  build() {
    this.router.put("/:id", (req, res) => this.controller.update(req, res));
    return this;
  }
}
