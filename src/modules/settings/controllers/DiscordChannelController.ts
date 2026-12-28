import { Request, Response } from "express";
import { DiscordChannelService } from "@/modules/settings/services/DiscordChannelService";
import { getId } from "@/shared/http/helpers/get-id";
import { respond } from "@/shared/http/helpers/respond";

export class DiscordChannelController {
  private service;

  constructor(service = new DiscordChannelService()) {
    this.service = service;
  }

  getAll(response: Response) {
    return respond(response, () => this.service.getAll());
  }

  create(request: Request, response: Response) {
    return respond(response, () => this.service.create(request.body));
  }

  update(request: Request<{ id: string }>, response: Response) {
    return respond(response, () => this.service.update(getId(request.params.id), request.body));
  }

  delete(request: Request<{ id: string }>, response: Response) {
    return respond(response, () => this.service.delete(getId(request.params.id)));
  }
}
