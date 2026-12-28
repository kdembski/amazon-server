import { afterEach, describe, expect, it, vi } from "vitest";
import { CurrencyExchangeRateService } from "@/modules/currency/services/CurrencyExchangeRateService";
import { CurrencyExchangeRateRepository } from "@/modules/currency/repositories/CurrencyExchangeRateRepository";
import { PlnExchangeRateCache } from "@/modules/currency/services/PlnExchangeRateCache";
import { buildRate } from "@tests/support/factories";
import { resetSingleton } from "@tests/support/fakes";

const setup = () => {
  const repository = {
    getAll: vi.fn().mockResolvedValue([]),
    getByTargetCode: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    upsertBySourceAndTarget: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue({}),
  };
  const service = new CurrencyExchangeRateService(
    repository as unknown as CurrencyExchangeRateRepository
  );
  return { service, repository };
};

describe("CurrencyExchangeRateService", () => {
  afterEach(() => resetSingleton(PlnExchangeRateCache));

  it("delegates reads", async () => {
    const { service, repository } = setup();
    await service.getByTargetCode("PLN");
    expect(repository.getByTargetCode).toHaveBeenCalledWith("PLN");
    await service.getAll();
    expect(repository.getAll).toHaveBeenCalled();
  });

  it.each<[string, (service: CurrencyExchangeRateService) => Promise<unknown>]>([
    ["create", (service) => service.create({ value: 4, sourceId: 1, targetId: 2 })],
    ["update", (service) => service.update(3, { value: 5 })],
    ["delete", (service) => service.delete(3)],
  ])("%s makes the next getPlnRates read the rates again", async (_name, change) => {
    const { service, repository } = setup();
    await service.getPlnRates();

    await change(service);
    await service.getPlnRates();

    expect(repository.getByTargetCode).toHaveBeenCalledTimes(2);
  });

  it("upsertBySourceAndTarget maps the dto with the create and update mappers", async () => {
    const { service, repository } = setup();
    await service.upsertBySourceAndTarget(
      { sourceId: 1, targetId: 2 },
      { value: 4.1 }
    );
    expect(repository.upsertBySourceAndTarget).toHaveBeenCalledWith(
      { sourceId: 1, targetId: 2 },
      expect.objectContaining({
        value: 4.1,
        sourceId: 1,
        targetId: 2,
        createdAt: expect.any(Date),
      }),
      expect.objectContaining({ value: 4.1, updatedAt: expect.any(Date) })
    );
  });

  it("wires creatable, updatable and deletable to the repository", async () => {
    const { service, repository } = setup();
    await service.creatable.create({ value: 4, sourceId: 1, targetId: 2 });
    await service.updatable.update(3, { value: 5 });
    await service.deletable.delete(3);
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ value: 4, createdAt: expect.any(Date) })
    );
    expect(repository.update).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ value: 5, updatedAt: expect.any(Date) })
    );
    expect(repository.delete).toHaveBeenCalledWith(3);
  });

  it("getPlnRates fetches once and serves the cache afterwards", async () => {
    const { service, repository } = setup();
    const rates = [buildRate()];
    repository.getByTargetCode.mockResolvedValue(rates);

    const first = await service.getPlnRates();
    const second = await service.getPlnRates();

    expect(first).toBe(rates);
    expect(second).toBe(rates);
    expect(repository.getByTargetCode).toHaveBeenCalledTimes(1);
    expect(repository.getByTargetCode).toHaveBeenCalledWith("PLN");
  });

  it("getPlnRates refetches after an hour", async () => {
    const { service, repository } = setup();
    const now = vi.spyOn(Date, "now").mockReturnValue(0);
    await service.getPlnRates();

    now.mockReturnValue(60 * 60 * 1000 - 1);
    await service.getPlnRates();
    expect(repository.getByTargetCode).toHaveBeenCalledTimes(1);

    now.mockReturnValue(60 * 60 * 1000);
    await service.getPlnRates();
    expect(repository.getByTargetCode).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it("refreshPlnRates replaces the cached rates", async () => {
    const { service, repository } = setup();
    const oldRates = [buildRate({ value: 4 })];
    const newRates = [buildRate({ value: 5 })];
    repository.getByTargetCode.mockResolvedValue(oldRates);
    await service.getPlnRates();
    repository.getByTargetCode.mockResolvedValue(newRates);

    await service.refreshPlnRates();

    expect(await service.getPlnRates()).toBe(newRates);
    expect(repository.getByTargetCode).toHaveBeenCalledTimes(2);
  });

  it("refreshPlnRates is visible to another service instance", async () => {
    const a = setup();
    const b = setup();
    const rates = [buildRate()];
    a.repository.getByTargetCode.mockResolvedValue(rates);

    await a.service.refreshPlnRates();

    expect(await b.service.getPlnRates()).toBe(rates);
    expect(b.repository.getByTargetCode).not.toHaveBeenCalled();
  });
});
