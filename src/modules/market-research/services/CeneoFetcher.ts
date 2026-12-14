import { randomBytes } from "node:crypto";
import { parse } from "node-html-parser";
import { CeneoSearchParser } from "@/modules/market-research/services/CeneoSearchParser";
import { BrowserFetcher, DESKTOP_HEADERS } from "@/shared/http/BrowserFetcher";
import { CookieSession } from "@/shared/http/CookieSession";

const UNLOCK_URL = "https://www.ceneo.pl/Generate/F";
const TIMEOUT_MS = 15_000;

// Ceneo answers an unknown IP with a block page whose script posts a browser fingerprint hash to /Generate/F; Ceneo
// accepts any hash and then lets the cookies it set through, from the same IP only.
export class CeneoFetcher {
  private session;
  private fetcher;
  private parser;

  constructor(
    fetchFn: typeof fetch = fetch,
    sleep?: (ms: number) => Promise<void>,
    parser = new CeneoSearchParser()
  ) {
    this.session = new CookieSession(fetchFn);
    this.fetcher = new BrowserFetcher(this.session.fetch, sleep);
    this.parser = parser;
  }

  async getHtml(url: string) {
    const html = await this.fetcher.getHtml(url);
    if (!this.parser.isBlocked(html)) return html;

    await this.unlock(html);
    const unlocked = await this.fetcher.getHtml(url);
    if (this.parser.isBlocked(unlocked)) throw new Error(`Fetching ${url} returned a block page after unlocking`);
    return unlocked;
  }

  private async unlock(html: string) {
    const token = parse(html).querySelector('input[name="__RequestVerificationToken"]')?.getAttribute("value");
    if (!token) {
      const snippet = html.replace(/\s+/g, " ").slice(0, 2000);
      throw new Error(`The Ceneo block page has no verification token: ${snippet}`);
    }

    const response = await this.session.fetch(UNLOCK_URL, {
      method: "POST",
      headers: {
        ...DESKTOP_HEADERS,
        Accept: "*/*",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        Origin: "https://www.ceneo.pl",
        Referer: "https://www.ceneo.pl/",
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin",
      },
      body: new URLSearchParams({ Hash: randomBytes(16).toString("hex"), __RequestVerificationToken: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Unlocking Ceneo failed with status ${response.status}`);
  }
}
