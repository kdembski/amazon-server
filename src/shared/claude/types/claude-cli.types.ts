export interface ClaudeCliImage {
  url: string;
}

export type ClaudeCliContent = string | ClaudeCliImage;

export interface ClaudeCliOptions {
  model?: "opus" | "sonnet" | "haiku";
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  // A cache write costs 2x the input price, so false is cheaper for a long prompt that is never repeated.
  cached?: boolean;
}

export interface ClaudeCliRun {
  output: unknown;
  usage: { turns?: number; tokens?: object };
}
