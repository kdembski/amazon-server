import { Request, Response } from "express";
import { UpdatableServiceI } from "@/shared/crud/interfaces/UpdatableServiceI";
import { UpdatableControllerI } from "@/shared/crud/interfaces/UpdatableControllerI";
import { getId } from "@/shared/http/helpers/get-id";
import { getObjectBody } from "@/shared/http/helpers/get-object-body";
import { respond } from "@/shared/http/helpers/respond";

export class UpdatableController<UpdateDto, Model> implements UpdatableControllerI<UpdateDto> {
  private service;

  constructor(service: UpdatableServiceI<UpdateDto, Model>) {
    this.service = service;
  }

  update(request: Request<{ id: string }, {}, UpdateDto>, response: Response) {
    return respond(response, () => this.service.update(getId(request.params.id), getObjectBody(request)));
  }
}
