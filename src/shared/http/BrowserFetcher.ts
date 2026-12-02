export const DESKTOP_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const MOBILE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 15_000;
const HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
  "sec-ch-ua": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
};

// Fetches pages with the headers of a browser, which sites that block bare clients accept.
export class BrowserFetcher {
  private fetchFn;
  private sleep;
  private headers;

  constructor(
    fetchFn: typeof fetch = fetch,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    userAgent = DESKTOP_USER_AGENT
  ) {
    this.fetchFn = fetchFn;
    this.sleep = sleep;
    this.headers = { ...HEADERS, "User-Agent": userAgent };
  }

  async getHtml(url: string): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.getAttempt(url);
      } catch (error) {
        if (attempt === MAX_ATTEMPTS) throw error;
        await this.sleep(1000 * attempt);
      }
    }
  }

  private async getAttempt(url: string) {
    const response = await this.fetchFn(url, { headers: this.headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Fetching ${url} failed with status ${response.status}`);
    return response.text();
  }
}
