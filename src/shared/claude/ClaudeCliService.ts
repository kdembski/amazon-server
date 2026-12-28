import _ from "lodash";
import { execFile as execFileCallback, ExecFileException, ExecFileOptions } from "node:child_process";
import { promisify } from "node:util";
import { ClaudeCliContent, ClaudeCliRun } from "@/shared/claude/types/claude-cli.types";

type ExecFile = (
  file: string,
  args: string[],
  options: ExecFileOptions
) => Promise<{ stdout: string | Buffer }> & { child: { stdin: { end(input: string): void } | null } };

interface ClaudeCliOptions {
  model?: "opus" | "sonnet" | "haiku";
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  // A cache write costs 2x the input price, so false is cheaper for a long prompt that is never repeated.
  cached?: boolean;
}

interface ClaudeCliResult {
  type: string;
  is_error: boolean;
  result: string;
  structured_output?: unknown;
  num_turns?: number;
  modelUsage?: Record<string, object>;
}

type ContentBlock = { type: "text"; text: string } | { type: "image"; source: { type: "url"; url: string } };

const MAX_TURNS = "8";
const TIMEOUT_MS = 300_000;
const MAX_OUTPUT_BYTES = 10 * 1024 * 1024;
const MAX_FAILURE_TEXT = 500;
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
  async run(
    content: ClaudeCliContent | ClaudeCliContent[],
    systemPrompt: string,
    schema: object,
    { model = "opus", effort, cached = true }: ClaudeCliOptions = {}
  ): Promise<ClaudeCliRun> {
    const cli = this.execFile("claude", this.getArgs(systemPrompt, schema, model, effort), {
      timeout: TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES,
      env: this.getEnv(cached),
    });
    cli.child.stdin?.end(this.getInput(content));
    const { stdout } = await cli.catch((error) => {
      throw new Error(this.getFailureMessage(error));
    });

    return this.getRun(this.getResult(String(stdout)));
  }

  private getArgs(systemPrompt: string, schema: object, model: string, effort?: string): string[] {
    return [
      "-p",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
      "--system-prompt", systemPrompt,
      "--tools", "",
      "--strict-mcp-config",
      "--model", model,
      ...(effort ? ["--effort", effort] : []),
      "--max-turns", MAX_TURNS,
      "--no-session-persistence",
      "--json-schema", JSON.stringify(schema),
    ];
  }

  private getEnv(cached: boolean) {
    return {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN,
      ...(!cached && { DISABLE_PROMPT_CACHING: "1" }),
    };
  }

  private getInput(content: ClaudeCliContent | ClaudeCliContent[]) {
    const message = { role: "user", content: this.getBlocks(_.castArray(content)) };
    return `${JSON.stringify({ type: "user", message })}\n`;
  }

  private getRun(result: ClaudeCliResult): ClaudeCliRun {
    if (result.is_error) throw new Error(`Claude CLI failed: ${result.result}`);
    if (result.structured_output === undefined) {
      throw new Error(`Claude CLI returned no structured output: ${result.result}`);
    }

    return {
      output: result.structured_output,
      usage: {
        turns: result.num_turns,
        tokens: _.mapValues(result.modelUsage, (usage) => _.omit(usage, OMITTED_USAGE_FIELDS)),
      },
    };
  }

  // Consecutive texts go in as one block, joined by newlines
  private getBlocks(content: ClaudeCliContent[]) {
    const blocks: ContentBlock[] = [];
    for (const part of content) {
      if (typeof part !== "string") {
        blocks.push({ type: "image", source: { type: "url", url: part.url } });
        continue;
      }

      const last = blocks.at(-1);
      if (last?.type === "text") {
        last.text += `\n${part}`;
        continue;
      }

      blocks.push({ type: "text", text: part });
    }

    return blocks;
  }

  // The message of an execFile error starts with the whole command, prompts included, so the reason comes from the output
  private getFailureMessage({ message, code, signal, stdout, stderr }: ExecFileException) {
    const result = _.attempt(() => this.getResult(String(stdout)));
    const answer = _.isError(result) || !result.result ? stdout : result.result;
    const output = _.compact([answer, stderr].map((text) => this.getTail(text))).join("\n");

    return `Claude CLI failed (${signal ?? code ?? "no exit code"}): ${output || message.slice(0, MAX_FAILURE_TEXT)}`;
  }

  private getTail(text = "") {
    return text.trim().slice(-MAX_FAILURE_TEXT);
  }

  private getResult(stdout: string) {
    const messages: ClaudeCliResult[] = stdout.trim().split("\n").map((line) => JSON.parse(line));
    const result = messages.find((message) => message.type === "result");
    if (!result) throw new Error("Claude CLI returned no result");
    return result;
  }
}
