export interface OnDemandRequestDto {
  id: string;
  input: unknown;
  timeoutMs: number;
}

export type OnDemandResultDto =
  | { id: string; status: "ok"; output: unknown }
  | { id: string; status: "failed"; error: string };
