import _ from "lodash";
import { AmazonAdCategoryCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCategoryCreateMapper";
import { AmazonAdCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCreateMapper";
import { AmazonAdRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdRepository";
import { AmazonAdCategoryRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdCategoryRepository";
import { CreatableService } from "@/shared/crud/services/CreatableService";
import { DeletableService } from "@/shared/crud/services/DeletableService";
import { SelectableService } from "@/shared/crud/services/SelectableService";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { AmazonAdValidator } from "@/modules/marketplaces/amazon/validators/AmazonAdValidator";
import { ActivityCountService } from "@/modules/monitoring/services/ActivityCountService";
import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";

export class AmazonAdService {
  private repository;
  private categoryRepository;
  private activityCountService;
  private createMapper;
  private categoryCreateMapper;
  private validator;
  private logger;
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
    deletable = new DeletableService(repository),
    validator = new AmazonAdValidator(),
    logger = SystemLogService.getInstance()
  ) {
    this.repository = repository;
    this.categoryRepository = categoryRepository;
    this.activityCountService = activityCountService;
    this.createMapper = createMapper;
    this.categoryCreateMapper = categoryCreateMapper;
    this.selectable = selectable;
    this.creatable = creatable;
    this.deletable = deletable;
    this.validator = validator;
    this.logger = logger;
  }

  getCount(from?: Date, to?: Date) {
    return this.repository.getCount(from, to);
  }

  // Invalid ads are left out: the scraper drops a batch answered with 400
  async createMany(ads: unknown[]) {
    const [dtos, invalid] = _.partition(ads, (ad): ad is AmazonAdCreateDto => this.validator.isStorable(ad));
    if (invalid.length) {
      this.logger.warn("AmazonAdService", `Skipped ${invalid.length} invalid ads`, { ads: invalid });
    }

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
