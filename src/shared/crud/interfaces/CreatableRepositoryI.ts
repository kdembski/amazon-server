export interface CreatableRepositoryI<CreateInput, Model> {
  create: (data: CreateInput) => Promise<Model>;
}
