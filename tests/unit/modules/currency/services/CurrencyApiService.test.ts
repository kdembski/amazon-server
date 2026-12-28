import { describe, expect, it, vi } from "vitest";
import { CurrencyApiService } from "@/modules/currency/services/CurrencyApiService";

const setup = () => {
  const fetch = vi.fn().mockResolvedValue({ json: async () => ({ data: { EUR: 0.25 } }) });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

describe("CurrencyApiService", () => {
  it("reads the latest rates with the key from the env", async () => {
    vi.stubEnv("CURRENCY_API_KEY", "key");
    const fetch = setup();

    const rates = await new CurrencyApiService().latest({ base_currency: "PLN", currencies: "EUR,SEK" });

    expect(rates).toEqual({ data: { EUR: 0.25 } });
    expect(fetch).toHaveBeenCalledWith(
      "https://api.freecurrencyapi.com/v1/latest?base_currency=PLN&currencies=EUR%2CSEK",
      { headers: { apikey: "key" } }
    );
  });

  it("sends an empty key without the env", async () => {
    vi.stubEnv("CURRENCY_API_KEY", undefined);
    const fetch = setup();

    await new CurrencyApiService().latest({ base_currency: "PLN", currencies: "EUR" });

    expect(fetch.mock.calls[0][1]).toEqual({ headers: { apikey: "" } });
  });
});
