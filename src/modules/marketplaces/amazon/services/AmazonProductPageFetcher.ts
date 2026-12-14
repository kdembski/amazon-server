import { parse } from "node-html-parser";
import { AmazonProductPageParser } from "@/modules/marketplaces/amazon/services/AmazonProductPageParser";
import { BrowserFetcher, MOBILE_HEADERS } from "@/shared/http/BrowserFetcher";
import { CookieSession } from "@/shared/http/CookieSession";

const TIMEOUT_MS = 15_000;

// Amazon answers some requests with a captcha page whose only field, the answer, is already filled in; submitting
// its form sets the cookies that let the next requests through.
export class AmazonProductPageFetcher {
  private session;
  private fetcher;
  private parser;

  constructor(
    fetchFn: typeof fetch = fetch,
    sleep?: (ms: number) => Promise<void>,
    parser = new AmazonProductPageParser()
  ) {
    this.session = new CookieSession(fetchFn);
    this.fetcher = new BrowserFetcher(this.session.fetch, sleep, MOBILE_HEADERS);
    this.parser = parser;
  }

  async getHtml(url: string) {
    const html = await this.fetcher.getHtml(url);
    if (this.parser.isProductPage(html)) return html;

    await this.unlock(url, html);
    const unlocked = await this.fetcher.getHtml(url);
    if (!this.parser.isProductPage(unlocked)) throw new Error(`Fetching ${url} returned a block page after unlocking`);
    return unlocked;
  }

  private async unlock(url: string, html: string) {
    const form = parse(html).querySelector('form[action*="validateCaptcha"]');
    if (!form) throw new Error(`Fetching ${url} returned a block page without a captcha form`);

    const action = new URL(form.getAttribute("action")!, url);
    for (const input of form.querySelectorAll("input[name]")) {
      action.searchParams.set(input.getAttribute("name")!, input.getAttribute("value") ?? "");
    }
    // The answer comes with a redirect whose cookies a followed redirect would drop.
    const response = await this.session.fetch(action, {
      headers: { ...MOBILE_HEADERS, Referer: url, "Sec-Fetch-Site": "same-origin" },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status >= 400) throw new Error(`Unlocking Amazon failed with status ${response.status}`);
  }
}
