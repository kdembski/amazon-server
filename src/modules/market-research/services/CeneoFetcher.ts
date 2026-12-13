import { randomBytes } from "node:crypto";
import { parse } from "node-html-parser";
import { CeneoSearchParser } from "@/modules/market-research/services/CeneoSearchParser";
import { BrowserFetcher, DESKTOP_HEADERS } from "@/shared/http/BrowserFetcher";

const UNLOCK_URL = "https://www.ceneo.pl/Generate/F";
const TIMEOUT_MS = 15_000;

// Ceneo answers an unknown IP with a block page whose script posts a browser fingerprint hash to /Generate/F; Ceneo
// accepts any hash and then lets the cookies it set through, from the same IP only.
export class CeneoFetcher {
  private cookies = new Map<string, string>();
  private fetchFn;
  private fetcher;
  private parser;

  constructor(
    fetchFn: typeof fetch = fetch,
    sleep?: (ms: number) => Promise<void>,
    parser = new CeneoSearchParser()
  ) {
    this.fetchFn = fetchFn;
    this.fetcher = new BrowserFetcher((url, init) => this.fetchWithCookies(url, init), sleep);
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
    if (!token) throw new Error("The Ceneo block page has no verification token");

    const response = await this.fetchWithCookies(UNLOCK_URL, {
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

  private async fetchWithCookies(url: string | URL | Request, init: RequestInit = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const headers = { ...(init.headers as Record<string, string>), ...(cookie ? { Cookie: cookie } : {}) };
    const response = await this.fetchFn(url, { ...init, headers });
    for (const setCookie of response.headers.getSetCookie()) {
      const [pair] = setCookie.split(";");
      const index = pair.indexOf("=");
      this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return response;
  }
}
