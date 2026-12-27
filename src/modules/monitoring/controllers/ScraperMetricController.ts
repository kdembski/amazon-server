import { ScraperMetricService } from "@/modules/monitoring/services/ScraperMetricService";
import { ScraperStatsService } from "@/modules/monitoring/services/ScraperStatsService";
import { ScraperStatusService } from "@/modules/monitoring/services/ScraperStatusService";
import { ScraperMetricValidator } from "@/modules/monitoring/services/ScraperMetricValidator";
import { TimeRangeValidator } from "@/modules/monitoring/services/TimeRangeValidator";
import { IdempotencyCache } from "@/shared/http/IdempotencyCache";
import { respond } from "@/shared/http/helpers/respond";
import { Request, Response } from "express";

export class ScraperMetricController {
  private service;
  private validator;
  private rangeValidator;
  private statsService;
  private statusService;

  constructor(
    service = new ScraperMetricService(),
    validator = new ScraperMetricValidator(),
    rangeValidator = new TimeRangeValidator(),
    statsService = new ScraperStatsService(),
    statusService = new ScraperStatusService()
  ) {
    this.service = service;
    this.validator = validator;
    this.rangeValidator = rangeValidator;
    this.statsService = statsService;
    this.statusService = statusService;
  }

  addMetrics(request: Request<{ name: string }, {}, unknown>, response: Response) {
    return respond(response, async () => {
      const name = this.validator.validateName(request.params.name);
      const dto = this.validator.validateMetrics(request.body);
      const stored = await this.service.add(name, dto, IdempotencyCache.getKey(request));
      return { stored };
    });
  }

  getSummaries(request: Request, response: Response) {
    return respond(response, () => this.statsService.getSummaries(this.rangeValidator.validate(request.query)));
  }

  getSeries(request: Request, response: Response) {
    return respond(response, () => this.statsService.getSeries(this.rangeValidator.validate(request.query)));
  }

  getCountSeries(request: Request, response: Response) {
    return respond(response, () => this.statsService.getCountSeries(this.rangeValidator.validate(request.query)));
  }

  getBreakdown(request: Request, response: Response) {
    return respond(response, () => {
      const range = this.rangeValidator.validate(request.query);
      const by = this.validator.validateBreakdownKey(request.query.by);
      return this.statsService.getBreakdown(range, by);
    });
  }

  getStatuses(response: Response) {
    return respond(response, () => this.statusService.getStatuses());
  }
}
