import { describe, expect, it, vi } from "vitest";
import { CeneoFetcher } from "@/modules/market-research/services/CeneoFetcher";

const SEARCH_URL = "https://www.ceneo.pl/;szukaj-a";
const RESULTS = '<div class="cat-prod-row"></div>';
const BLOCK = '<form action="/Generate/F"><input name="__RequestVerificationToken" type="hidden" value="tok" /></form>';

const response = (body: string, cookies: string[] = [], status = 200) => {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(body, { status, headers });
};

const setup = (...responses: Response[]) => {
  const fetchFn = vi.fn();
  for (const result of responses) fetchFn.mockResolvedValueOnce(result);
  const fetcher = new CeneoFetcher(fetchFn as never, async () => {});
  return { fetcher, fetchFn };
};

describe("CeneoFetcher", () => {
  it("returns a results page without unlocking or cookies", async () => {
    const { fetcher, fetchFn } = setup(response(RESULTS));

    await expect(fetcher.getHtml(SEARCH_URL)).resolves.toBe(RESULTS);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][1].headers.Cookie).toBeUndefined();
  });

  it("unlocks a block page with the token and the cookies, then fetches the page again", async () => {
    const { fetcher, fetchFn } = setup(
      response(BLOCK, ["__utmf=a=b; path=/; HttpOnly", "anti=x; path=/"]),
      response("", ["sv3=s; path=/"]),
      response(RESULTS)
    );

    await expect(fetcher.getHtml(SEARCH_URL)).resolves.toBe(RESULTS);

    const [unlockUrl, unlock] = fetchFn.mock.calls[1];
    expect(unlockUrl).toBe("https://www.ceneo.pl/Generate/F");
    expect(unlock.method).toBe("POST");
    expect(unlock.headers.Cookie).toBe("__utmf=a=b; anti=x");
    expect(unlock.headers["X-Requested-With"]).toBe("XMLHttpRequest");
    expect(unlock.signal).toBeInstanceOf(AbortSignal);
    const body = unlock.body as URLSearchParams;
    expect(body.get("__RequestVerificationToken")).toBe("tok");
    expect(body.get("Hash")).toMatch(/^[0-9a-f]{32}$/);
    expect(fetchFn.mock.calls[2]).toEqual([SEARCH_URL, expect.objectContaining({ headers: expect.objectContaining({ Cookie: "__utmf=a=b; anti=x; sv3=s" }) })]);
  });

  it("keeps the cookies for later searches", async () => {
    const { fetcher, fetchFn } = setup(response(BLOCK, ["__utmf=a"]), response(""), response(RESULTS), response(RESULTS));

    await fetcher.getHtml(SEARCH_URL);
    await fetcher.getHtml(SEARCH_URL);

    expect(fetchFn).toHaveBeenCalledTimes(4);
    expect(fetchFn.mock.calls[3][1].headers.Cookie).toBe("__utmf=a");
  });

  it("throws when the page is still blocked after unlocking", async () => {
    const { fetcher } = setup(response(BLOCK), response(""), response(BLOCK));

    await expect(fetcher.getHtml(SEARCH_URL)).rejects.toThrow(`Fetching ${SEARCH_URL} returned a block page after unlocking`);
  });

  it("throws when the block page has no token", async () => {
    const { fetcher, fetchFn } = setup(response("<html></html>"));

    await expect(fetcher.getHtml(SEARCH_URL)).rejects.toThrow("The Ceneo block page has no verification token: <html></html>");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("throws when unlocking fails", async () => {
    const { fetcher } = setup(response(BLOCK), response("", [], 403));

    await expect(fetcher.getHtml(SEARCH_URL)).rejects.toThrow("Unlocking Ceneo failed with status 403");
  });
});
