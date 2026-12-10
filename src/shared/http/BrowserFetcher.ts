const MAX_ATTEMPTS = 6;
const TIMEOUT_MS = 15_000;
export const DESKTOP_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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
// The headers of Safari on an iPhone, which sends no client hints.
export const MOBILE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "pl-PL,pl;q=0.9",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
};

// Fetches pages with the headers of a browser, which sites that block bare clients accept.
export class BrowserFetcher {
  private fetchFn;
  private sleep;
  private headers;

  constructor(
    fetchFn: typeof fetch = fetch,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    headers = DESKTOP_HEADERS
  ) {
    this.fetchFn = fetchFn;
    this.sleep = sleep;
    this.headers = headers;
  }

  // A page that isBlocked recognises as a block page (captcha) counts as a failed attempt.
  async getHtml(url: string, isBlocked: (html: string) => boolean = () => false): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.getAttempt(url, isBlocked);
      } catch (error) {
        if (attempt === MAX_ATTEMPTS) throw error;
        await this.sleep(1000 * attempt);
      }
    }
  }

  private async getAttempt(url: string, isBlocked: (html: string) => boolean) {
    const response = await this.fetchFn(url, { headers: this.headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Fetching ${url} failed with status ${response.status}`);
    const html = await response.text();
    if (isBlocked(html)) throw new Error(`Fetching ${url} returned a block page`);
    return html;
  }
}
