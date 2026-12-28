import { Response } from "express";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { DeletableController } from "@/shared/crud/controllers/DeletableController";
import { respond } from "@/shared/http/helpers/respond";
import { UpdatableController } from "@/shared/crud/controllers/UpdatableController";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";

export class CurrencyExchangeRateController {
  private service;
  creatable;
  updatable;
  deletable;

  constructor(
    service = new CurrencyExchangeRateService(),
    creatable = new CreatableController(service),
    updatable = new UpdatableController(service),
    deletable = new DeletableController(service)
  ) {
    this.service = service;
    this.creatable = creatable;
    this.updatable = updatable;
    this.deletable = deletable;
  }

  getAll(response: Response) {
    return respond(response, () => this.service.getAll());
  }
}
