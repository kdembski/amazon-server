import { Response } from "express";
import { ResponseErrorService } from "@/shared/http/ResponseErrorService";

// Sends the result of `getResult` as JSON, or its error through ResponseErrorService
export async function respond(response: Response, getResult: () => unknown) {
  try {
    response.json(await getResult());
  } catch (error) {
    new ResponseErrorService(response).send(error);
  }
}
