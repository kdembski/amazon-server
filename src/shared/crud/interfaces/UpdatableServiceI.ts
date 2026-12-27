export interface UpdatableServiceI<UpdateDto, Model> {
  update: (id: number, data: UpdateDto) => Promise<Model>;
}
