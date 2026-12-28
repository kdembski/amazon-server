import { Request } from "express";
import { isRecord } from "@/shared/common/helpers/is-record";
import { HttpError } from "@/shared/http/HttpError";

export function getObjectBody<T>(request: Request<any, any, T>): T {
  const { body } = request;
  if (!isRecord(body)) throw new HttpError(400, "Request body must be an object");

  return body;
}
