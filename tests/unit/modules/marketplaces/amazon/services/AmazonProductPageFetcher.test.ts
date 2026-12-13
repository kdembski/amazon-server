import { describe, expect, it, vi } from "vitest";
import { AmazonProductPageFetcher } from "@/modules/marketplaces/amazon/services/AmazonProductPageFetcher";

const PAGE_URL = "https://www.amazon.pl/dp/B000TEST01";
const PRODUCT = '<span id="productTitle">A</span>';
const CAPTCHA = `<form method="get" action="/errors_page/validateCaptcha">
  <input type="hidden" name="amzn" value="k+y==" />
  <input type="hidden" name="amzn-r" value="&#047;" />
  <input type="hidden" name="field-keywords" value="RPRBCN" />
  <input type="hidden" name="empty" />
  <button type="submit">Kontynuuj zakupy</button>
</form>`;

const response = (body: string, cookies: string[] = [], status = 200) => {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(body, { status, headers });
};

const setup = (...responses: Response[]) => {
  const fetchFn = vi.fn();
  for (const result of responses) fetchFn.mockResolvedValueOnce(result);
  const fetcher = new AmazonProductPageFetcher(fetchFn as never, async () => {});
  return { fetcher, fetchFn };
};

describe("AmazonProductPageFetcher", () => {
  it("returns a product page with the mobile headers and without unlocking", async () => {
    const { fetcher, fetchFn } = setup(response(PRODUCT));

    await expect(fetcher.getHtml(PAGE_URL)).resolves.toBe(PRODUCT);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][1].headers["User-Agent"]).toContain("iPhone");
  });

  it("submits the captcha form without following its redirect, then fetches the page with the cookies", async () => {
    const { fetcher, fetchFn } = setup(
      response(CAPTCHA, ["session-id=s"]),
      new Response(null, { status: 302, headers: [["Set-Cookie", "x-amz-captcha-1=c"], ["Location", "/"]] }),
      response(PRODUCT)
    );

    await expect(fetcher.getHtml(PAGE_URL)).resolves.toBe(PRODUCT);

    const [action, init] = fetchFn.mock.calls[1];
    expect(action.origin + action.pathname).toBe("https://www.amazon.pl/errors_page/validateCaptcha");
    expect(Object.fromEntries(action.searchParams)).toEqual({
      amzn: "k+y==",
      "amzn-r": "/",
      "field-keywords": "RPRBCN",
      empty: "",
    });
    expect(init.redirect).toBe("manual");
    expect(init.headers.Referer).toBe(PAGE_URL);
    expect(init.headers.Cookie).toBe("session-id=s");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(fetchFn.mock.calls[2][1].headers.Cookie).toBe("session-id=s; x-amz-captcha-1=c");
  });

  it("throws when the page is still blocked after unlocking", async () => {
    const { fetcher } = setup(response(CAPTCHA), response(""), response(CAPTCHA));

    await expect(fetcher.getHtml(PAGE_URL)).rejects.toThrow(
      `Fetching ${PAGE_URL} returned a block page after unlocking`
    );
  });

  it("throws for a block page without a captcha form", async () => {
    const { fetcher, fetchFn } = setup(response("<html></html>"));

    await expect(fetcher.getHtml(PAGE_URL)).rejects.toThrow(
      `Fetching ${PAGE_URL} returned a block page without a captcha form`
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("throws when submitting the captcha fails", async () => {
    const { fetcher } = setup(response(CAPTCHA), response("", [], 403));

    await expect(fetcher.getHtml(PAGE_URL)).rejects.toThrow("Unlocking Amazon failed with status 403");
  });
});
