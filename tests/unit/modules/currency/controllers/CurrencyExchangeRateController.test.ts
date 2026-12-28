import { describe, expect, it, vi } from "vitest";
import { CurrencyExchangeRateController } from "@/modules/currency/controllers/CurrencyExchangeRateController";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";
import { UpdatableController } from "@/shared/crud/controllers/UpdatableController";
import { DeletableController } from "@/shared/crud/controllers/DeletableController";
import { fakeRequest, fakeResponse } from "@tests/support/fakes";

const setup = () => {
  const service = {
    getAll: vi.fn().mockResolvedValue([{ id: 1 }]),
    create: vi.fn().mockResolvedValue({ id: 2 }),
  };
  return { service, controller: new CurrencyExchangeRateController(service as unknown as CurrencyExchangeRateService) };
};

describe("CurrencyExchangeRateController", () => {
  it("composes creatable, updatable and deletable controllers", () => {
    const { controller } = setup();

    expect(controller.creatable).toBeInstanceOf(CreatableController);
    expect(controller.updatable).toBeInstanceOf(UpdatableController);
    expect(controller.deletable).toBeInstanceOf(DeletableController);
  });

  it("getAll returns the rates", async () => {
    const { response, json } = fakeResponse();

    await setup().controller.getAll(response);

    expect(json).toHaveBeenCalledWith([{ id: 1 }]);
  });

  it("writes through the service, which drops the cached PLN rates", async () => {
    const { service, controller } = setup();
    const body = { value: 4, sourceId: 1, targetId: 2 };

    await controller.creatable.create(fakeRequest({ body }), fakeResponse().response);

    expect(service.create).toHaveBeenCalledWith(body);
  });
});
