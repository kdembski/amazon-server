export interface UpdatableRepositoryI<UpdateInput, Model> {
  update: (id: number, data: UpdateInput) => Promise<Model>;
}
