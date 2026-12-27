import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { CreatableRepositoryI } from "@/shared/crud/interfaces/CreatableRepositoryI";
import { CreatableServiceI } from "@/shared/crud/interfaces/CreatableServiceI";
import { PrismaErrorCode, PrismaLikeError } from "@/shared/common/types/prisma-error.types";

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

  async createMany(dtos: CreateDto[]) {
    const models: Model[] = [];

    for (const dto of dtos) {
      try {
        models.push(await this.create(dto));
      } catch (error) {
        if ((error as PrismaLikeError | undefined)?.code !== PrismaErrorCode.UniqueConstraint) throw error;
      }
    }

    return models;
  }
}
