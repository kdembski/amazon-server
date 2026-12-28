import { describe, expect, it } from "vitest";
import { getObjectBody } from "@/shared/http/helpers/get-object-body";
import { fakeRequest } from "@tests/support/fakes";

describe("getObjectBody", () => {
  it("returns an object body", () => {
    expect(getObjectBody(fakeRequest({ body: { a: 1 } }))).toEqual({ a: 1 });
  });

  it.each([[undefined], [null], [[]], ["a"]])("rejects %j", (body) => {
    expect(() => getObjectBody(fakeRequest({ body }))).toThrow(expect.objectContaining({ status: 400 }));
  });
});
