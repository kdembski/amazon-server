import { Request, Response } from "express";

export interface UpdatableControllerI<UpdateDto> {
  update: (
    request: Request<{ id: string }, {}, UpdateDto>,
    response: Response
  ) => void;
}
