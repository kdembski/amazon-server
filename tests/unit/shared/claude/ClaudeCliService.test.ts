import { describe, expect, it, vi } from "vitest";
import { ClaudeCliService } from "@/shared/claude/ClaudeCliService";

const schema = { type: "object", properties: { verdict: { type: "string" } } };

const setup = (result: Promise<object> | object) => {
  const end = vi.fn();
  const execFile = vi.fn(() => {
    const stdout = (lines: object) => ({ stdout: [{ type: "system" }, lines].map((line) => JSON.stringify(line)).join("\n") });
    const promise = result instanceof Promise ? result : Promise.resolve(stdout({ type: "result", ...result }));
    return Object.assign(promise, { child: { stdin: { end } } });
  });
  return { service: new ClaudeCliService(execFile as never), execFile, end };
};

const sentMessage = (end: ReturnType<typeof vi.fn>) => JSON.parse(end.mock.calls[0][0]);

describe("ClaudeCliService", () => {
  it("runs claude without tools and with the schema and returns its structured output and usage", async () => {
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "token");
    vi.stubEnv("DATABASE_URL", "mysql://secret");
    const { service, execFile, end } = setup({
      is_error: false,
      result: "{}",
      structured_output: { verdict: "NIE" },
      num_turns: 3,
      total_cost_usd: 0.05,
      modelUsage: {
        "claude-sonnet-5-5": {
          inputTokens: 10,
          costUSD: 0.05,
          costBasis: "list",
          contextWindow: 1000000,
          maxOutputTokens: 128000,
          canonicalModel: "claude-sonnet-5-5",
          provider: "firstParty",
        },
      },
    });

    await expect(service.run("prompt", "system", schema)).resolves.toEqual({
      output: { verdict: "NIE" },
      usage: { turns: 3, tokens: { "claude-sonnet-5-5": { inputTokens: 10 } } },
    });

    const [file, args, options] = execFile.mock.calls[0] as unknown as [string, string[], { timeout: number; env: object }];
    expect(file).toBe("claude");
    expect(args).toEqual([
      "-p",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
      "--system-prompt", "system",
      "--tools", "",
      "--strict-mcp-config",
      "--model", "opus",
      "--max-turns", "8",
      "--no-session-persistence",
      "--json-schema", JSON.stringify(schema),
    ]);
    expect(options.timeout).toBe(300_000);
    expect(options.env).toEqual({
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CLAUDE_CODE_OAUTH_TOKEN: "token",
    });
    expect(sentMessage(end)).toEqual({
      type: "user",
      message: { role: "user", content: [{ type: "text", text: "prompt" }] },
    });
    expect(end.mock.calls[0][0].endsWith("\n")).toBe(true);
  });

  it("sends each image by URL where it stands and joins consecutive texts by newlines", async () => {
    const { service, end } = setup({ is_error: false, result: "{}", structured_output: {} });

    await service.run(
      [
        "product",
        { url: "https://m.media-amazon.com/images/I/a.jpg" },
        "Offers:",
        "1. offer",
        { url: "https://image.ceneostatic.pl/b.jpg" },
      ],
      "system",
      schema
    );

    expect(sentMessage(end).message.content).toEqual([
      { type: "text", text: "product" },
      { type: "image", source: { type: "url", url: "https://m.media-amazon.com/images/I/a.jpg" } },
      { type: "text", text: "Offers:\n1. offer" },
      { type: "image", source: { type: "url", url: "https://image.ceneostatic.pl/b.jpg" } },
    ]);
  });

  it("runs claude with the given model", async () => {
    const { service, execFile } = setup({ is_error: false, result: "{}", structured_output: {} });

    await service.run("p", "s", schema, { model: "haiku" });

    const [, args] = execFile.mock.calls[0] as unknown as [string, string[]];
    expect(args[args.indexOf("--model") + 1]).toBe("haiku");
    expect(args).not.toContain("--effort");
  });

  it("runs claude with the given effort", async () => {
    const { service, execFile } = setup({ is_error: false, result: "{}", structured_output: {} });

    await service.run("p", "s", schema, { model: "haiku", effort: "low" });

    const [, args] = execFile.mock.calls[0] as unknown as [string, string[]];
    expect(args[args.indexOf("--effort") + 1]).toBe("low");
  });

  it("turns the prompt cache off for an uncached run", async () => {
    const { service, execFile } = setup({ is_error: false, result: "{}", structured_output: {} });

    await service.run("p", "s", schema, { model: "haiku", effort: "low", cached: false });

    const [, , options] = execFile.mock.calls[0] as unknown as [string, string[], { env: object }];
    expect(options.env).toEqual(expect.objectContaining({ DISABLE_PROMPT_CACHING: "1" }));
  });

  it("rejects when claude reports an error", async () => {
    const { service } = setup({ is_error: true, result: "limit reached" });

    await expect(service.run("p", "s", schema)).rejects.toThrow("Claude CLI failed: limit reached");
  });

  it("rejects when the process fails", async () => {
    const { service } = setup(Promise.reject(new Error("timeout")));

    await expect(service.run("p", "s", schema)).rejects.toThrow("timeout");
  });

  const failWith = (fields: object) => {
    const command = `Command failed: claude -p ${"prompt ".repeat(500)}`;
    return setup(Promise.reject(Object.assign(new Error(command), fields))).service.run("p", "s", schema);
  };

  it("rejects with the result and stderr of a failed process, without its command", async () => {
    const stdout = JSON.stringify({ type: "result", is_error: true, result: "usage limit reached" });

    await expect(failWith({ code: 1, stdout, stderr: "warning\n" })).rejects.toThrow(
      /^Claude CLI failed \(1\): usage limit reached\nwarning$/
    );
  });

  it.each([
    ["no JSON", `${"x".repeat(600)} last line`],
    ["a result without a text", `${JSON.stringify({ type: "result", pad: "x".repeat(600), subtype: "last line" })}`],
  ])("rejects with the end of the output when it holds %s", async (_name, stdout) => {
    const error = await failWith({ signal: "SIGTERM", stdout, stderr: "" }).catch((error: Error) => error);

    expect((error as Error).message).toMatch(/^Claude CLI failed \(SIGTERM\): x+.*last line/);
    expect((error as Error).message.length).toBeLessThan(600);
  });

  it("rejects when claude returns no structured output", async () => {
    const { service } = setup({ is_error: false, result: "Nie mogę ocenić" });

    await expect(service.run("p", "s", schema)).rejects.toThrow(
      "Claude CLI returned no structured output: Nie mogę ocenić"
    );
  });

  it("rejects when claude returns no result message", async () => {
    const { service } = setup(Promise.resolve({ stdout: JSON.stringify({ type: "system" }) }));

    await expect(service.run("p", "s", schema)).rejects.toThrow("Claude CLI returned no result");
  });
});
