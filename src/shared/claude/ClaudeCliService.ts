import _ from "lodash";
import { execFile as execFileCallback, ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";

type ExecFile = (
  file: string,
  args: string[],
  options: ExecFileOptions
) => Promise<{ stdout: string | Buffer }> & { child: { stdin: { end(input: string): void } | null } };

interface ClaudeCliResult {
  type: string;
  is_error: boolean;
  result: string;
  structured_output?: unknown;
  num_turns?: number;
  modelUsage?: Record<string, object>;
}

export interface ClaudeCliImage {
  url: string;
}

export type ClaudeCliContent = string | ClaudeCliImage;

export type ClaudeCliModel = "opus" | "sonnet" | "haiku";

export type ClaudeCliEffort = "low" | "medium" | "high" | "xhigh" | "max";

type ContentBlock = { type: "text"; text: string } | { type: "image"; source: { type: "url"; url: string } };

export interface ClaudeCliRun {
  output: unknown;
  usage: { turns?: number; tokens?: object };
}

const OMITTED_USAGE_FIELDS = [
  "costUSD",
  "costBasis",
  "contextWindow",
  "maxOutputTokens",
  "canonicalModel",
  "provider",
];

// Runs `claude -p` on the Claude subscription (CLAUDE_CODE_OAUTH_TOKEN) without tools and without the server's
// other env vars; the server fetches pages itself, so prompt injection in them can run nothing and reach no secrets.
export class ClaudeCliService {
  private execFile;

  constructor(execFile: ExecFile = promisify(execFileCallback) as unknown as ExecFile) {
    this.execFile = execFile;
  }

  // Resolves with the answer matching `schema` (--json-schema) and the usage; images go in by URL where they stand.
  // A cache write costs 2x the input price, so `cached` = false is cheaper for a long prompt that is never repeated.
  async run(
    content: ClaudeCliContent | ClaudeCliContent[],
    systemPrompt: string,
    schema: object,
    model: ClaudeCliModel = "opus",
    effort?: ClaudeCliEffort,
    cached = true
  ): Promise<ClaudeCliRun> {
    const cli = this.execFile(
      "claude",
      [
        "-p",
        "--input-format", "stream-json",
        "--output-format", "stream-json",
        "--verbose",
        "--system-prompt", systemPrompt,
        "--tools", "",
        "--strict-mcp-config",
        "--model", model,
        ...(effort ? ["--effort", effort] : []),
        "--max-turns", "8",
        "--no-session-persistence",
        "--json-schema", JSON.stringify(schema),
      ],
      {
        timeout: 300_000,
        maxBuffer: 10 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN,
          ...(!cached && { DISABLE_PROMPT_CACHING: "1" }),
        },
      }
    );
    const message = { role: "user", content: this.getBlocks(_.castArray(content)) };
    cli.child.stdin?.end(`${JSON.stringify({ type: "user", message })}\n`);
    const { stdout } = await cli;

    const output = this.getResult(String(stdout));
    if (output.is_error) throw new Error(`Claude CLI failed: ${output.result}`);
    if (output.structured_output === undefined) {
      throw new Error(`Claude CLI returned no structured output: ${output.result}`);
    }
    return {
      output: output.structured_output,
      usage: {
        turns: output.num_turns,
        tokens: _.mapValues(output.modelUsage, (usage) => _.omit(usage, OMITTED_USAGE_FIELDS)),
      },
    };
  }

  // Consecutive texts go in as one block, joined by newlines
  private getBlocks(content: ClaudeCliContent[]) {
    const blocks: ContentBlock[] = [];
    for (const part of content) {
      const last = blocks.at(-1);
      if (typeof part !== "string") blocks.push({ type: "image", source: { type: "url", url: part.url } });
      else if (last?.type === "text") last.text += `\n${part}`;
      else blocks.push({ type: "text", text: part });
    }
    return blocks;
  }

  private getResult(stdout: string) {
    const messages: ClaudeCliResult[] = stdout.trim().split("\n").map((line) => JSON.parse(line));
    const result = messages.find((message) => message.type === "result");
    if (!result) throw new Error("Claude CLI returned no result");
    return result;
  }
}
