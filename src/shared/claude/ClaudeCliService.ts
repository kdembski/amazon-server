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
  label: string;
  url: string;
}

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

  // Resolves with the answer matching `schema` (--json-schema) and the usage; each image goes in by URL after its label.
  async run(prompt: string, systemPrompt: string, schema: object, images: ClaudeCliImage[] = []): Promise<ClaudeCliRun> {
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
        "--model", "sonnet",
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
        },
      }
    );
    const content = [
      ...images.flatMap(({ label, url }) => [
        { type: "text", text: label },
        { type: "image", source: { type: "url", url } },
      ]),
      { type: "text", text: prompt },
    ];
    cli.child.stdin?.end(`${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`);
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

  private getResult(stdout: string) {
    const messages: ClaudeCliResult[] = stdout.trim().split("\n").map((line) => JSON.parse(line));
    const result = messages.find((message) => message.type === "result");
    if (!result) throw new Error("Claude CLI returned no result");
    return result;
  }
}
