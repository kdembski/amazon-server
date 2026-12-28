import { describe, expect, it, vi } from "vitest";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { fakeRequest, fakeResponse } from "@tests/support/fakes";

const setup = () => {
  const service = {
    create: vi.fn().mockResolvedValue({ id: 1 }),
  };
  return { service, controller: new CreatableController(service) };
};

describe("CreatableController", () => {
  it("creates a single item from an object body", async () => {
    const { service, controller } = setup();
    const { response, json } = fakeResponse();

    await controller.create(fakeRequest({ body: { name: "a" } }), response);

    expect(service.create).toHaveBeenCalledWith({ name: "a" });
    expect(json).toHaveBeenCalledWith({ id: 1 });
  });

  it.each([[[{ name: "a" }]], [undefined]])("answers 400 for the body %j", async (body) => {
    const { service, controller } = setup();
    const { response, status } = fakeResponse();

    await controller.create(fakeRequest({ body }), response);

    expect(status).toHaveBeenCalledWith(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it("sends an error response when the service throws", async () => {
    const { service, controller } = setup();
    service.create.mockRejectedValue({ code: "P2002", meta: { driverAdapterError: { cause: { constraint: { index: "x" } } } } });
    const { response, status, send, json } = fakeResponse();

    await controller.create(fakeRequest({ body: {} }), response);

    expect(status).toHaveBeenCalledWith(422);
    expect(send).toHaveBeenCalledWith("Unique constraint failed on the 'x'");
    expect(json).not.toHaveBeenCalled();
  });
});
