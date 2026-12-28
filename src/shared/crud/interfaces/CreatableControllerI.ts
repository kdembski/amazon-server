import { Request, Response } from "express";

export interface CreatableControllerI<CreateDto> {
  create: (
    request: Request<{}, {}, CreateDto>,
    response: Response
  ) => void;
}
