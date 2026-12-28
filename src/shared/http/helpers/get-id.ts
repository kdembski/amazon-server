import { HttpError } from "@/shared/http/HttpError";
import { isId } from "@/shared/http/helpers/is-id";

// The id of a path parameter
export function getId(value: string) {
  const id = /^\d+$/.test(value) ? Number(value) : undefined;
  if (!isId(id)) throw new HttpError(400, `id ${JSON.stringify(value)} must be a positive integer`);

  return id;
}
