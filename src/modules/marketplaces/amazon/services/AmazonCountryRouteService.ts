import { AmazonCountryRouteCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteCreateMapper";
import { AmazonCountryRouteUpdateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonCountryRouteUpdateMapper";
import { AmazonCountryRouteRepository } from "@/modules/marketplaces/amazon/repositories/AmazonCountryRouteRepository";
import { CreatableService } from "@/shared/crud/services/CreatableService";
import { DeletableService } from "@/shared/crud/services/DeletableService";
import { UpdatableService } from "@/shared/crud/services/UpdatableService";

export class AmazonCountryRouteService {
  private repository;
  deletable;
  creatable;
  updatable;

  constructor(
    repository = new AmazonCountryRouteRepository(),
    deletable = new DeletableService(repository),
    creatable = new CreatableService(repository, new AmazonCountryRouteCreateMapper()),
    updatable = new UpdatableService(repository, new AmazonCountryRouteUpdateMapper())
  ) {
    this.repository = repository;
    this.deletable = deletable;
    this.creatable = creatable;
    this.updatable = updatable;
  }

  getAll() {
    return this.repository.getAll();
  }
}
