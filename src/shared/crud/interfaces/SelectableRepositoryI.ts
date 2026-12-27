export interface SelectableRepositoryI<SelectResult> {
  getById: (id: number) => Promise<SelectResult>;
}
