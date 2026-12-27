import { UpdatableControllerI } from "@/shared/crud/interfaces/UpdatableControllerI";
import { Router } from "express";

export class UpdatableRouter<UpdateDto> {
  private controller;
  readonly router;

  constructor(
    controller: UpdatableControllerI<UpdateDto>,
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
