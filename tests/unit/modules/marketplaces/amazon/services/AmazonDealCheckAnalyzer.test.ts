import { describe, expect, it, vi } from "vitest";
import { AmazonDealCheckAnalyzer } from "@/modules/marketplaces/amazon/services/AmazonDealCheckAnalyzer";
import {
  AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
  AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-product-prompt";
import {
  AMAZON_DEAL_CHECK_VALUATION_PROMPT,
  AMAZON_DEAL_CHECK_VALUATION_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-valuation-prompt";
import { MarketOffers } from "@/modules/market-research/types/market-offer";
import { buildAd } from "../../../../../support/factories";
import { fakeSystemLogService } from "../../../../../support/fakes";

const productOutput = (overrides: object = {}) => ({
  query: "logitech mx master 3s",
  attributes: "Logitech MX Master 3S mysz grafitowa 1 szt",
  queries: ["Logitech 910-006559"],
  similarQuery: "mysz bezprzewodowa",
  ...overrides,
});
const valuationOutput = (overrides: object = {}) => ({
  price: [299],
  estimate: [320],
  similar: [],
  sale: 305,
  cost: 250,
  reasoning: "Ceneo zgodne z szacunkiem.",
  ...overrides,
});
const productUsage = { turns: 1 };
const valuationUsage = { turns: 2 };
const productOffers: MarketOffers = {
  ceneo: [{ name: "Logitech MX Master 3S Grafitowy", price: 299 }],
  skapiec: [{ name: "Logitech MX Master 3S Grafitowy 910-007501", price: 299, offers: 16 }],
};
const similarOffers: MarketOffers = { ceneo: [], skapiec: null };

const setup = (
  outputs: unknown[] = [productOutput(), valuationOutput()],
  page: string | Error = "<html>",
  details: string | null = "Tytuł: Logitech MX Master 3S"
) => {
  const run = vi.fn();
  run.mockResolvedValueOnce({ output: outputs[0], usage: productUsage });
  run.mockResolvedValueOnce({ output: outputs[1], usage: valuationUsage });
  const getHtml = page instanceof Error ? vi.fn().mockRejectedValue(page) : vi.fn().mockResolvedValue(page);
  const getDetails = vi.fn().mockReturnValue(details);
  const isProductPage = vi.fn().mockReturnValue(true);
  const getOffers = vi.fn().mockResolvedValueOnce(productOffers).mockResolvedValueOnce(similarOffers);
  const logger = fakeSystemLogService();
  const getPlnRates = vi.fn().mockResolvedValue([{ source: { code: "EUR" }, value: 4.25 }]);
  const analyzer = new AmazonDealCheckAnalyzer(
    { run } as never,
    { getHtml } as never,
    { getDetails, isProductPage } as never,
    { getOffers } as never,
    { getPlnRates } as never,
    logger.service
  );
  return { analyzer, run, getHtml, getDetails, isProductPage, getOffers, logger };
};

const ad = buildAd({ asin: "B000TEST01", name: "Logitech MX Master 3S" });
const prices = [
  { country: "Niemcy", value: "59.99", currency: "EUR" },
  { country: "Polska", value: "299.00", currency: "PLN" },
  { country: "Szwecja", value: "700.00", currency: "SEK" },
];

describe("AmazonDealCheckAnalyzer", () => {
  it("fetches the amazon.pl product page and sends its text, title, category and image to the product stage", async () => {
    const { analyzer, run, getHtml, getDetails } = setup();

    await analyzer.getAnalysis(ad, prices);

    expect(getHtml).toHaveBeenCalledWith("https://www.amazon.pl/dp/B000TEST01", expect.any(Function));
    expect(getDetails).toHaveBeenCalledWith("<html>");
    const [prompt, systemPrompt, schema, imageUrl] = run.mock.calls[0];
    expect(prompt).toBe(
      [
        "Tytuł: Logitech MX Master 3S",
        "ASIN: B000TEST01",
        `Kategoria: ${ad.category.name}`,
        "Strona produktu Amazon:",
        "Tytuł: Logitech MX Master 3S",
      ].join("\n")
    );
    expect(systemPrompt).toBe(AMAZON_DEAL_CHECK_PRODUCT_PROMPT);
    expect(schema).toBe(AMAZON_DEAL_CHECK_PRODUCT_SCHEMA);
    expect(imageUrl).toBe(ad.image);
  });

  it("treats a page without a product as a block page", async () => {
    const { analyzer, getHtml, isProductPage } = setup();

    await analyzer.getAnalysis(ad, prices);

    const isBlocked = getHtml.mock.calls[0][1];
    expect(isBlocked("<captcha>")).toBe(false);
    isProductPage.mockReturnValue(false);
    expect(isBlocked("<captcha>")).toBe(true);
    expect(isProductPage).toHaveBeenCalledWith("<captcha>");
  });

  it("sends no image when the ad has none", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(buildAd({ image: "" }), prices);

    expect(run.mock.calls[0][3]).toBeUndefined();
  });

  it("uses brak danych and logs a warning when the product page fails", async () => {
    const error = new Error("503");
    const { analyzer, run, logger } = setup(undefined, error);

    await analyzer.getAnalysis(ad, prices);

    expect(run.mock.calls[0][0]).toContain("Strona produktu Amazon:\nbrak danych");
    expect(logger.warn).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Fetching the Amazon product page failed", {
      asin: "B000TEST01",
      url: "https://www.amazon.pl/dp/B000TEST01",
      error,
    });
  });

  it("uses brak danych when the page has no product", async () => {
    const { analyzer, run } = setup(undefined, "<captcha>", null);

    await analyzer.getAnalysis(ad, prices);

    expect(run.mock.calls[0][0]).toContain("Strona produktu Amazon:\nbrak danych");
  });

  it("searches with the cleaned queries and the similar query", async () => {
    const { analyzer, getOffers } = setup([
      productOutput({ queries: [" A ", "", "A", "B", "C", "D"], similarQuery: " mysz bezprzewodowa " }),
      valuationOutput(),
    ]);

    await analyzer.getAnalysis(ad, prices);

    expect(getOffers.mock.calls).toEqual([[["A", "B", "C"]], [["mysz bezprzewodowa"]]]);
  });

  it("sends the attributes, prices and offers to the valuation stage without the image", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(ad, prices);

    const [prompt, systemPrompt, schema, imageUrl] = run.mock.calls[1];
    expect(prompt).toBe(
      [
        "Parametry: Logitech MX Master 3S mysz grafitowa 1 szt",
        "Ceny:",
        "Niemcy: 59.99 EUR (254.96 zł)",
        "Polska: 299.00 PLN",
        "Szwecja: 700.00 SEK (brak kursu)",
        "Oferty produktu:",
        "Ceneo:",
        "- Logitech MX Master 3S Grafitowy: 299 zł",
        "Skąpiec:",
        "- Logitech MX Master 3S Grafitowy 910-007501: 299 zł (16 ofert)",
        "Oferty podobnych:",
        "Ceneo:",
        "brak wyników",
        "Skąpiec:",
        "brak danych",
      ].join("\n")
    );
    expect(systemPrompt).toBe(AMAZON_DEAL_CHECK_VALUATION_PROMPT);
    expect(schema).toBe(AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
    expect(imageUrl).toBeUndefined();
  });

  it("merges both stage outputs and usages and returns the fetched sources", async () => {
    const { analyzer } = setup();

    await expect(analyzer.getAnalysis(ad, prices)).resolves.toEqual({
      output: { ...productOutput(), ...valuationOutput() },
      usage: { product: productUsage, valuation: valuationUsage },
      sources: { details: "Tytuł: Logitech MX Master 3S", offers: productOffers, similar: similarOffers },
    });
  });

  it.each([
    ["no queries", { query: "x", similarQuery: "" }],
    ["queries not an array", productOutput({ queries: "a" })],
    ["a query not a string", productOutput({ queries: [1] })],
    ["no similar query", { query: "x", queries: ["a"] }],
    ["no object", "Nie wiem"],
    ["null", null],
  ])("returns undefined and skips the valuation when the product stage returns %s", async (_, invalid) => {
    const { analyzer, run, getOffers, logger } = setup([invalid]);

    await expect(analyzer.getAnalysis(ad, prices)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(1);
    expect(getOffers).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "product",
      answer: invalid,
    });
  });

  it("returns undefined when the valuation stage returns no sale", async () => {
    const { analyzer, logger } = setup([productOutput(), { reasoning: "?" }]);

    await expect(analyzer.getAnalysis(ad, prices)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "valuation",
      answer: { reasoning: "?" },
    });
  });
});
