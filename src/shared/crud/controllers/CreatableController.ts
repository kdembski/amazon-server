import { Request, Response } from "express";
import { CreatableServiceI } from "@/shared/crud/interfaces/CreatableServiceI";
import { CreatableControllerI } from "@/shared/crud/interfaces/CreatableControllerI";
import { getObjectBody } from "@/shared/http/helpers/get-object-body";
import { respond } from "@/shared/http/helpers/respond";

export class CreatableController<CreateDto, Model> implements CreatableControllerI<CreateDto> {
  private service;

  constructor(service: CreatableServiceI<CreateDto, Model>) {
    this.service = service;
  }

  create(request: Request<{}, {}, CreateDto>, response: Response) {
    return respond(response, () => this.service.create(getObjectBody(request)));
  }
}
