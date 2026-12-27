import { Request, Response } from "express";

export interface DeletableControllerI {
  delete: (request: Request<{ id: string }>, response: Response) => void;
}
