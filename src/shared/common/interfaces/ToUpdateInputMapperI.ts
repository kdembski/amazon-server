export interface ToUpdateInputMapperI<UpdateDto, UpdateInput> {
  toUpdateInput: (dto: UpdateDto) => UpdateInput;
}
