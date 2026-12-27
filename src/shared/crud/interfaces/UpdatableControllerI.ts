import { Request, Response } from "express";

export interface UpdatableControllerI<UpdateInput> {
  update: (
    request: Request<{ id: string }, {}, UpdateInput>,
    response: Response
  ) => void;
}
