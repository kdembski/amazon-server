export interface OnDemandRequestDto {
  id: string;
  input: unknown;
}

export type OnDemandResult =
  | { id: string; status: "ok"; output: unknown }
  | { id: string; status: "failed"; error: string };

export interface OnDemandBatchDto {
  results: OnDemandResult[];
}
