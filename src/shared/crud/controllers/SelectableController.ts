import { Request, Response } from "express";
import { SelectableServiceI } from "@/shared/crud/interfaces/SelectableServiceI";
import { SelectableControllerI } from "@/shared/crud/interfaces/SelectableControllerI";
import { getId } from "@/shared/http/helpers/get-id";
import { respond } from "@/shared/http/helpers/respond";

export class SelectableController<SelectResult> implements SelectableControllerI {
  private service;

  constructor(service: SelectableServiceI<SelectResult>) {
    this.service = service;
  }

  getById(request: Request<{ id: string }>, response: Response) {
    return respond(response, () => this.service.getById(getId(request.params.id)));
  }
}
