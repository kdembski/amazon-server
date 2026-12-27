export interface ClaudeCliImage {
  url: string;
}

export type ClaudeCliContent = string | ClaudeCliImage;

export interface ClaudeCliRun {
  output: unknown;
  usage: { turns?: number; tokens?: object };
}
