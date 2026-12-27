export interface DeletableRepositoryI<Model> {
  delete: (id: number) => Promise<Model>;
}
