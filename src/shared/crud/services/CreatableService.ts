import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { CreatableRepositoryI } from "@/shared/crud/interfaces/CreatableRepositoryI";
import { CreatableServiceI } from "@/shared/crud/interfaces/CreatableServiceI";

export class CreatableService<CreateDto, CreateInput, Model>
  implements CreatableServiceI<CreateDto, Model>
{
  private repository;
  private mapper;

  constructor(
    repository: CreatableRepositoryI<CreateInput, Model>,
    mapper: ToCreateInputMapperI<CreateDto, CreateInput>
  ) {
    this.repository = repository;
    this.mapper = mapper;
  }

  create(dto: CreateDto) {
    const input = this.mapper.toCreateInput(dto);
    return this.repository.create(input);
  }
}
