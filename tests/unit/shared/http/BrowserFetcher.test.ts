import { describe, expect, it, vi } from "vitest";
import { BrowserFetcher, MOBILE_HEADERS } from "@/shared/http/BrowserFetcher";

const response = (status: number, body = "") => new Response(body, { status });

const setup = (...results: (Response | Error)[]) => {
  const fetchFn = vi.fn();
  for (const result of results) {
    if (result instanceof Error) fetchFn.mockRejectedValueOnce(result);
    else fetchFn.mockResolvedValueOnce(result);
  }
  const sleep = vi.fn(async () => {});
  return { fetcher: new BrowserFetcher(fetchFn as never, sleep), fetchFn, sleep };
};

describe("BrowserFetcher", () => {
  it("sends Chrome headers with a timeout signal and returns the body", async () => {
    const { fetcher, fetchFn, sleep } = setup(response(200, "<html>"));

    await expect(fetcher.getHtml("https://x")).resolves.toBe("<html>");

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://x");
    expect(init.headers["User-Agent"]).toContain("Chrome/131.0.0.0");
    expect(init.headers["Accept-Language"]).toBe("pl-PL,pl;q=0.9,en;q=0.8");
    expect(init.headers.Accept).toMatch(/^text\/html,/);
    expect(init.headers["sec-ch-ua"]).toContain("Google Chrome");
    expect(init.headers["Sec-Fetch-Mode"]).toBe("navigate");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("sends the given headers", async () => {
    const fetchFn = vi.fn().mockResolvedValue(response(200));

    await new BrowserFetcher(fetchFn, undefined, MOBILE_HEADERS).getHtml("https://x");

    const { headers } = fetchFn.mock.calls[0][1];
    expect(headers["User-Agent"]).toContain("iPhone");
    expect(headers["sec-ch-ua"]).toBeUndefined();
  });

  it("retries a block page", async () => {
    const { fetcher, sleep } = setup(response(200, "captcha"), response(200, "ok"));

    await expect(fetcher.getHtml("https://x", (html) => html === "captcha")).resolves.toBe("ok");
    expect(sleep).toHaveBeenCalledWith(1000);
  });

  it("throws after 6 block pages", async () => {
    const { fetcher } = setup(...Array.from({ length: 6 }, () => response(200, "captcha")));

    await expect(fetcher.getHtml("https://x", () => true)).rejects.toThrow("Fetching https://x returned a block page");
  });

  it("retries a failed attempt", async () => {
    const { fetcher, sleep } = setup(response(503), response(200, "ok"));

    await expect(fetcher.getHtml("https://x")).resolves.toBe("ok");
    expect(sleep).toHaveBeenCalledWith(1000);
  });

  it("retries a thrown error", async () => {
    const { fetcher } = setup(new Error("timeout"), response(200, "ok"));

    await expect(fetcher.getHtml("https://x")).resolves.toBe("ok");
  });

  it("uses the global fetch and waits between attempts by default", async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn().mockResolvedValueOnce(response(503)).mockResolvedValueOnce(response(200, "ok"));
    vi.stubGlobal("fetch", fetchFn);

    const html = new BrowserFetcher().getHtml("https://x");
    await vi.advanceTimersByTimeAsync(1000);

    await expect(html).resolves.toBe("ok");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("throws the last error after 6 failed attempts", async () => {
    const { fetcher, fetchFn, sleep } = setup(...Array.from({ length: 6 }, () => response(403)));

    await expect(fetcher.getHtml("https://x")).rejects.toThrow("Fetching https://x failed with status 403");
    expect(fetchFn).toHaveBeenCalledTimes(6);
    expect(sleep.mock.calls).toEqual([[1000], [2000], [3000], [4000], [5000]]);
  });
});
