export interface SelectableServiceI<SelectResult> {
  getById: (id: number) => Promise<SelectResult>;
}
