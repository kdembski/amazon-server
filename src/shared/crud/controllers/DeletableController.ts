import { Request, Response } from "express";
import { DeletableServiceI } from "@/shared/crud/interfaces/DeletableServiceI";
import { DeletableControllerI } from "@/shared/crud/interfaces/DeletableControllerI";
import { getId } from "@/shared/http/helpers/get-id";
import { respond } from "@/shared/http/helpers/respond";

export class DeletableController<Model> implements DeletableControllerI {
  private service;

  constructor(service: DeletableServiceI<Model>) {
    this.service = service;
  }

  delete(request: Request<{ id: string }>, response: Response) {
    return respond(response, () => this.service.delete(getId(request.params.id)));
  }
}
