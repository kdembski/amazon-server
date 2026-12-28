import {
  CurrencyExchangeRateCreateDto,
  CurrencyExchangeRateUpdateDto,
} from "@/modules/currency/dtos/CurrencyExchangeRateDtos";
import { CurrencyExchangeRateCreateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateCreateMapper";
import { CurrencyExchangeRateUpdateMapper } from "@/modules/currency/mappers/CurrencyExchangeRateUpdateMapper";
import { CurrencyExchangeRateRepository } from "@/modules/currency/repositories/CurrencyExchangeRateRepository";
import { PlnExchangeRateCache } from "@/modules/currency/services/PlnExchangeRateCache";
import { CreatableService } from "@/shared/crud/services/CreatableService";
import { DeletableService } from "@/shared/crud/services/DeletableService";
import { UpdatableService } from "@/shared/crud/services/UpdatableService";

// The api process does not run CurrencyExchangeRateCronService, so it rereads the rates the worker stores.
const PLN_RATE_TTL_MS = 60 * 60 * 1000;

export class CurrencyExchangeRateService {
  private repository;
  deletable;
  creatable;
  updatable;
  private createMapper;
  private updateMapper;
  private plnRateCache;

  constructor(
    repository = new CurrencyExchangeRateRepository(),
    deletable = new DeletableService(repository),
    createMapper = new CurrencyExchangeRateCreateMapper(),
    creatable = new CreatableService(repository, createMapper),
    updateMapper = new CurrencyExchangeRateUpdateMapper(),
    updatable = new UpdatableService(repository, updateMapper),
    plnRateCache = PlnExchangeRateCache.getInstance()
  ) {
    this.repository = repository;
    this.deletable = deletable;
    this.creatable = creatable;
    this.updatable = updatable;
    this.createMapper = createMapper;
    this.updateMapper = updateMapper;
    this.plnRateCache = plnRateCache;
  }

  getAll() {
    return this.repository.getAll();
  }

  // Changed rates apply to the next price check
  async create(dto: CurrencyExchangeRateCreateDto) {
    const rate = await this.creatable.create(dto);
    this.invalidatePlnRates();
    return rate;
  }

  async update(id: number, dto: CurrencyExchangeRateUpdateDto) {
    const rate = await this.updatable.update(id, dto);
    this.invalidatePlnRates();
    return rate;
  }

  async delete(id: number) {
    const rate = await this.deletable.delete(id);
    this.invalidatePlnRates();
    return rate;
  }

  getByTargetCode(targetCode: string) {
    return this.repository.getByTargetCode(targetCode);
  }

  async getPlnRates() {
    const { rates, refreshedAt = 0 } = this.plnRateCache;
    if (!rates || Date.now() - refreshedAt >= PLN_RATE_TTL_MS) await this.refreshPlnRates();

    return this.plnRateCache.rates!;
  }

  async refreshPlnRates() {
    this.plnRateCache.rates = await this.getByTargetCode("PLN");
    this.plnRateCache.refreshedAt = Date.now();
  }

  upsertBySourceAndTarget(
    ids: { sourceId: number; targetId: number },
    dto: CurrencyExchangeRateUpdateDto
  ) {
    const create = this.createMapper.toCreateInput({ ...ids, ...dto });
    const update = this.updateMapper.toUpdateInput(dto);
    return this.repository.upsertBySourceAndTarget(ids, create, update);
  }

  private invalidatePlnRates() {
    this.plnRateCache.refreshedAt = undefined;
  }
}
