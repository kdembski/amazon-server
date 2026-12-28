import { Response, Request } from "express";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { DeletableController } from "@/shared/crud/controllers/DeletableController";
import { SelectableController } from "@/shared/crud/controllers/SelectableController";
import { IdempotencyCache } from "@/shared/http/IdempotencyCache";
import { respond } from "@/shared/http/helpers/respond";
import { getBatchSize } from "@/shared/http/helpers/batch-size";
import { AmazonAdService } from "@/modules/marketplaces/amazon/services/AmazonAdService";
import { AmazonAdScrapeResultService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapeResultService";
import { AmazonAdScrapingService } from "@/modules/marketplaces/amazon/services/AmazonAdScrapingService";
import { AmazonAdCreateDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import _ from "lodash";

export class AmazonAdController {
  private service;
  private scrapingService;
  private resultService;
  creatable;
  selectable;
  deletable;

  constructor(
    resultService = new AmazonAdScrapeResultService(),
    service = new AmazonAdService(),
    selectable = new SelectableController(service.selectable),
    creatable = new CreatableController(service.creatable),
    deletable = new DeletableController(service.deletable),
    scrapingService = new AmazonAdScrapingService()
  ) {
    this.service = service;
    this.selectable = selectable;
    this.creatable = creatable;
    this.deletable = deletable;
    this.scrapingService = scrapingService;
    this.resultService = resultService;
  }

  getForScraping(request: Request, response: Response) {
    return respond(response, () => this.scrapingService.getForScraping(getBatchSize(request.query.batchSize)));
  }

  create(request: Request<{}, {}, any>, response: Response) {
    if (!_.isArray(request.body)) return this.creatable.create(request, response);

    return respond(response, () => this.service.createMany(request.body));
  }

  applyBatch(request: Request<{}, {}, unknown>, response: Response) {
    return respond(response, () => this.resultService.applyBatch(request.body, IdempotencyCache.getKey(request)));
  }
}
