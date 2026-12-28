import { Response } from "express";
import { SystemLogService } from "@/shared/logging/services/SystemLogService";
import { isDatabaseUnavailable } from "@/shared/http/helpers/is-database-unavailable";
import { PrismaErrorCode, PrismaLikeError } from "@/shared/common/types/prisma-error.types";

type ResponseError = PrismaLikeError & { status?: unknown; message?: unknown };

export class ResponseErrorService {
  private response: Response;
  private logger;

  constructor(response: Response, logger = SystemLogService.getInstance()) {
    this.response = response;
    this.logger = logger;
  }

  send(error: unknown) {
    const status = this.getStatus(error);
    const message = this.getMessage(error);

    this.log(status, message, error);
    this.response.status(status).send(message);
  }

  private log(status: number, message: string | undefined, error: unknown) {
    const request = this.response.req;
    const target = request ? `${request.method} ${request.originalUrl}` : "Request";
    const context = {
      error,
      request: request && {
        method: request.method,
        path: request.originalUrl,
        params: request.params,
        query: request.query,
        body: request.body,
        status,
      },
    };
    const text = `${target} failed with ${status}: ${message}`;

    if (status >= 500) this.logger.error("ResponseErrorService", text, context);
    else this.logger.warn("ResponseErrorService", text, context);
  }

  private getMessage(error: unknown) {
    if (isDatabaseUnavailable(error)) return "Can't reach database server";

    const { code, message, meta } = (error ?? {}) as ResponseError;
    switch (code) {
      case PrismaErrorCode.UniqueConstraint:
        return `Unique constraint failed on the '${meta?.driverAdapterError?.cause?.constraint?.index}'`;
      case undefined: {
        const text = typeof message === "string" ? message : String(error);
        return text.split(/\r?\n/).pop();
      }
      default:
        return code + "::\n\n" + JSON.stringify(meta, null, 2);
    }
  }

  private getStatus(error: unknown): number {
    const { code, status } = (error ?? {}) as ResponseError;
    if (typeof status === "number") return status;
    if (isDatabaseUnavailable(error)) return 503;

    switch (code) {
      case PrismaErrorCode.UniqueConstraint:
      case PrismaErrorCode.ForeignKeyConstraint:
        return 422;
      case PrismaErrorCode.RecordNotFound:
        return 404;
      default:
        return 500;
    }
  }
}
