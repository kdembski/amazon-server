export interface CreatableServiceI<CreateDto, Model> {
  create: (data: CreateDto) => Promise<Model>;
  createMany: (data: CreateDto[]) => Promise<Model[]>;
}
