const LATEST_URL = "https://api.freecurrencyapi.com/v1/latest";

interface LatestRates {
  data: Record<string, number>;
}

export class CurrencyApiService {
  private apiKey;

  constructor(apiKey = process.env.CURRENCY_API_KEY ?? "") {
    this.apiKey = apiKey;
  }

  // The amounts of the comma-separated `currencies` one unit of `base_currency` buys
  async latest(params: { base_currency: string; currencies: string }): Promise<LatestRates> {
    const response = await fetch(`${LATEST_URL}?${new URLSearchParams(params)}`, { headers: { apikey: this.apiKey } });
    return (await response.json()) as LatestRates;
  }
}
