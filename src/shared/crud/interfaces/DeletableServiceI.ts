export interface DeletableServiceI<Model> {
  delete: (id: number) => Promise<Model>;
}
