import { AmazonAdDetailsCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdDetailsCreateMapper";
import { AmazonAdDetailsRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdDetailsRepository";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";

export class AmazonAdDetailsService {
  private repository;
  private mapper;

  constructor(repository = new AmazonAdDetailsRepository(), mapper = new AmazonAdDetailsCreateMapper()) {
    this.repository = repository;
    this.mapper = mapper;
  }

  async store(adId: number, details: AmazonDetailsOutput) {
    await this.repository.set(this.mapper.toCreateInput(adId, details));
  }
}
