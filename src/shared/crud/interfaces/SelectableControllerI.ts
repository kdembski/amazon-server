import { Request, Response } from "express";

export interface SelectableControllerI {
  getById: (request: Request<{ id: string }>, response: Response) => void;
}
