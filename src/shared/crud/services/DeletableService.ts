import { DeletableRepositoryI } from "@/shared/crud/interfaces/DeletableRepositoryI";
import { DeletableServiceI } from "@/shared/crud/interfaces/DeletableServiceI";

export class DeletableService<Model> implements DeletableServiceI<Model> {
  private repository;

  constructor(repository: DeletableRepositoryI<Model>) {
    this.repository = repository;
  }

  delete(id: number) {
    return this.repository.delete(id);
  }
}
