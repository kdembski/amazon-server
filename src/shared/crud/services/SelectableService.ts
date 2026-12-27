import { SelectableRepositoryI } from "@/shared/crud/interfaces/SelectableRepositoryI";
import { SelectableServiceI } from "@/shared/crud/interfaces/SelectableServiceI";

export class SelectableService<SelectResult>
  implements SelectableServiceI<SelectResult>
{
  private repository;

  constructor(repository: SelectableRepositoryI<SelectResult>) {
    this.repository = repository;
  }

  getById(id: number) {
    return this.repository.getById(id);
  }
}
