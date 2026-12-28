export interface CreatableServiceI<CreateDto, Model> {
  create: (data: CreateDto) => Promise<Model>;
}
