import { describe, expect, it, vi } from "vitest";
import { CookieSession } from "@/shared/http/CookieSession";

const response = (...cookies: string[]) => {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response("", { headers });
};

describe("CookieSession", () => {
  it("sends no Cookie header before the site sets one and keeps the given init", async () => {
    const fetchFn = vi.fn().mockResolvedValue(response());
    const signal = AbortSignal.timeout(1000);

    await new CookieSession(fetchFn).fetch("https://x", { method: "POST", headers: { Accept: "*/*" }, signal });

    expect(fetchFn).toHaveBeenCalledWith("https://x", { method: "POST", headers: { Accept: "*/*" }, signal });
  });

  it("sends back the cookies the site set, the newest value of each", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(response("a=1=2; path=/; HttpOnly", "b=x"))
      .mockResolvedValueOnce(response("b=y"))
      .mockResolvedValueOnce(response());
    const session = new CookieSession(fetchFn);

    await session.fetch("https://x");
    await session.fetch("https://x");
    await session.fetch("https://x");

    expect(fetchFn.mock.calls[1][1].headers).toEqual({ Cookie: "a=1=2; b=x" });
    expect(fetchFn.mock.calls[2][1].headers).toEqual({ Cookie: "a=1=2; b=y" });
  });
});
