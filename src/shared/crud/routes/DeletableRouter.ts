import { DeletableControllerI } from "@/shared/crud/interfaces/DeletableControllerI";
import { Router } from "express";

export class DeletableRouter {
  private controller;
  readonly router;

  constructor(controller: DeletableControllerI, router = Router()) {
    this.controller = controller;
    this.router = router;
  }

  build() {
    this.router.delete("/:id", (req, res) => this.controller.delete(req, res));
    return this;
  }
}
