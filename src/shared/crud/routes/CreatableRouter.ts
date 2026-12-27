import { CreatableControllerI } from "@/shared/crud/interfaces/CreatableControllerI";
import { Router } from "express";

export class CreatableRouter<CreateDto> {
  private controller;
  readonly router;

  constructor(
    controller: CreatableControllerI<CreateDto>,
    router = Router()
  ) {
    this.controller = controller;
    this.router = router;
  }

  build() {
    this.router.post("/", (req, res) => this.controller.create(req, res));
    return this;
  }
}
