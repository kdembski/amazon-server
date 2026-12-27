import { SelectableControllerI } from "@/shared/crud/interfaces/SelectableControllerI";
import { Router } from "express";

export class SelectableRouter {
  private controller;
  readonly router;

  constructor(controller: SelectableControllerI, router = Router()) {
    this.controller = controller;
    this.router = router;
  }

  build() {
    this.router.get("/:id", (req, res) => this.controller.getById(req, res));
    return this;
  }
}
