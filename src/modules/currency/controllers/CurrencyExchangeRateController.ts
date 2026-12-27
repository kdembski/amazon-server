import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { DeletableController } from "@/shared/crud/controllers/DeletableController";
import { UpdatableController } from "@/shared/crud/controllers/UpdatableController";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";

export class CurrencyExchangeRateController {
  creatable;
  updatable;
  deletable;

  constructor(
    service = new CurrencyExchangeRateService(),
    creatable = new CreatableController(service.creatable),
    updatable = new UpdatableController(service.updatable),
    deletable = new DeletableController(service.deletable)
  ) {
    this.creatable = creatable;
    this.updatable = updatable;
    this.deletable = deletable;
  }
}
