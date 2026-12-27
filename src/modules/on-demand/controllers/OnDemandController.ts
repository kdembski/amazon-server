import { Site } from "@prisma/client";
import { Request, Response } from "express";
import { OnDemandQueue } from "@/modules/on-demand/services/OnDemandQueue";
import { OnDemandResultValidator } from "@/modules/on-demand/validators/OnDemandResultValidator";
import { OnDemandType } from "@/modules/on-demand/types/on-demand-type.types";
import { respond } from "@/shared/http/helpers/respond";
import { getBatchSize } from "@/shared/http/helpers/batch-size";

export class OnDemandController {
  private site;
  private type;
  private queue;
  private validator;

  constructor(
    site: Site,
    type: OnDemandType,
    queue = OnDemandQueue.getInstance(),
    validator = new OnDemandResultValidator()
  ) {
    this.site = site;
    this.type = type;
    this.queue = queue;
    this.validator = validator;
  }

  getForScraping(request: Request<{}, {}, {}, { batchSize: string }>, response: Response) {
    return respond(response, () => {
      return this.queue.getForScraping(this.site, this.type, getBatchSize(request.query.batchSize));
    });
  }

  applyBatch(request: Request<{}, {}, unknown>, response: Response) {
    return respond(response, () => {
      const results = this.validator.validateBatch(this.type, request.body);
      return { applied: this.queue.applyResults(this.site, this.type, results) };
    });
  }
}
