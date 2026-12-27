import _ from "lodash";
import { AmazonAdCategoryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryCreateMapper";
import { AmazonAdCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCreateMapper";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdCategoryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdCategoryRepository";
import { CreatableService } from "@/shared/crud/services/CreatableService";
import { DeletableService } from "@/shared/crud/services/DeletableService";
import { SelectableService } from "@/shared/crud/services/SelectableService";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";

export class AmazonAdService {
  private repository;
  private categoryRepository;
  private activityCountService;
  private createMapper;
  private categoryCreateMapper;
  selectable;
  creatable;
  deletable;

  constructor(
    repository = new AmazonAdRepository(),
    categoryRepository = new AmazonAdCategoryRepository(),
    activityCountService = new ActivityCountService(),
    createMapper = new AmazonAdCreateMapper(),
    categoryCreateMapper = new AmazonAdCategoryCreateMapper(),
    selectable = new SelectableService(repository),
    creatable = new CreatableService(repository, createMapper),
    deletable = new DeletableService(repository)
  ) {
    this.repository = repository;
    this.categoryRepository = categoryRepository;
    this.activityCountService = activityCountService;
    this.createMapper = createMapper;
    this.categoryCreateMapper = categoryCreateMapper;
    this.selectable = selectable;
    this.creatable = creatable;
    this.deletable = deletable;
  }

  getAll() {
    return this.repository.getAll();
  }

  getCount(from?: Date, to?: Date) {
    return this.repository.getCount(from, to);
  }

  async createMany(dtos: AmazonAdCreateDto[]) {
    const names = _.uniq(dtos.map((dto) => dto.categoryName));
    const categories = await Promise.all(
      names.map((name) => this.categoryRepository.upsertByName(this.categoryCreateMapper.toCreateInput({ name })))
    );
    const categoryIds = _.zipObject(names, categories.map((category) => category.id));

    const count = await this.repository.createMany(
      dtos.map((dto) => this.createMapper.toCreateManyInput(dto, categoryIds[dto.categoryName]))
    );

    this.activityCountService.incrementBy("ad_created", "amazon", count);
    return { count };
  }
}
