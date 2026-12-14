import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { AmazonAdPriceService } from "@/modules/marketplaces/amazon/services/AmazonAdPriceService";

export class AmazonAdPriceController {
  creatable;

  constructor(
    service = new AmazonAdPriceService(),
    creatable = new CreatableController(service.creatable)
  ) {
    this.creatable = creatable;
  }
}
