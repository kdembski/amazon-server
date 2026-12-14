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
  listingQuery: "logitech mx master 3s",
  attributes: "Logitech MX Master 3S mysz grafitowa 1 szt",
  marketQueries: ["Logitech 910-006559"],
  ...overrides,
});
const valuationOutput = (overrides: object = {}) => ({
  price: [299],
  estimate: [320],
  sale: 305,
  reasoning: "Ceneo zgodne z szacunkiem.",
  ...overrides,
});
const productUsage = { turns: 1 };
const valuationUsage = { turns: 2 };
const productOffers: MarketOffers = {
  ceneo: [{ name: "Logitech MX Master 3S Grafitowy", price: 299 }],
  skapiec: [{ name: "Logitech MX Master 3S Grafitowy 910-007501", price: 299, offers: 16 }],
};

const setup = (
  outputs: unknown[] = [productOutput(), valuationOutput()],
  page: string | Error = "<html>",
  details: string | null = "Tytuł: Logitech MX Master 3S"
) => {
  const run = vi.fn();
  outputs.forEach((output, index) => {
    run.mockResolvedValueOnce({ output, usage: index ? valuationUsage : productUsage });
  });
  const getHtml = page instanceof Error ? vi.fn().mockRejectedValue(page) : vi.fn().mockResolvedValue(page);
  const getDetails = vi.fn().mockReturnValue(details);
  const getOffers = vi.fn().mockResolvedValue(productOffers);
  const logger = fakeSystemLogService();
  const analyzer = new AmazonDealCheckAnalyzer(
    { run } as never,
    { getHtml } as never,
    { getDetails } as never,
    { getOffers } as never,
    logger.service
  );
  return { analyzer, run, getHtml, getDetails, getOffers, logger };
};

const ad = buildAd({ asin: "B000TEST01", name: "Logitech MX Master 3S" });

describe("AmazonDealCheckAnalyzer", () => {
  it("fetches the amazon.pl product page and sends its text, title, category and image to the product stage", async () => {
    const { analyzer, run, getHtml, getDetails } = setup();

    await analyzer.getAnalysis(ad);

    expect(getHtml).toHaveBeenCalledWith("https://www.amazon.pl/dp/B000TEST01");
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

  it("sends no image when the ad has none", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(buildAd({ image: "" }));

    expect(run.mock.calls[0][3]).toBeUndefined();
  });

  it("uses brak danych and logs a warning when the product page fails", async () => {
    const error = new Error("503");
    const { analyzer, run, logger } = setup(undefined, error);

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toContain("Strona produktu Amazon:\nbrak danych");
    expect(logger.warn).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Fetching the Amazon product page failed", {
      asin: "B000TEST01",
      url: "https://www.amazon.pl/dp/B000TEST01",
      error,
    });
  });

  it("uses brak danych when the page has no product", async () => {
    const { analyzer, run } = setup(undefined, "<captcha>", null);

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toContain("Strona produktu Amazon:\nbrak danych");
  });

  it("searches with the cleaned queries", async () => {
    const { analyzer, getOffers } = setup([
      productOutput({ marketQueries: [" A ", "", "A", "B", "C", "D"] }),
      valuationOutput(),
    ]);

    await analyzer.getAnalysis(ad);

    expect(getOffers.mock.calls).toEqual([[["A", "B", "C"]]]);
  });

  it("sends the attributes and the offers to the valuation stage without the image", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(ad);

    const [prompt, systemPrompt, schema, imageUrl] = run.mock.calls[1];
    expect(prompt).toBe(
      [
        "Parametry: Logitech MX Master 3S mysz grafitowa 1 szt",
        "Oferty produktu:",
        "Ceneo:",
        "- Logitech MX Master 3S Grafitowy: 299 zł",
        "Skąpiec:",
        "- Logitech MX Master 3S Grafitowy 910-007501: 299 zł (16 ofert)",
      ].join("\n")
    );
    expect(systemPrompt).toBe(AMAZON_DEAL_CHECK_VALUATION_PROMPT);
    expect(schema).toBe(AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
    expect(imageUrl).toBeUndefined();
  });

  it("sends brak wyników and brak danych per site", async () => {
    const { analyzer, run, getOffers } = setup();
    getOffers.mockResolvedValue({ ceneo: [], skapiec: null });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[1][0]).toContain("Ceneo:\nbrak wyników\nSkąpiec:\nbrak danych");
  });

  it("merges both stage outputs and usages and returns the fetched sources", async () => {
    const { analyzer } = setup();

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual({
      output: { ...productOutput(), ...valuationOutput() },
      usage: { product: productUsage, valuation: valuationUsage },
      sources: { details: "Tytuł: Logitech MX Master 3S", offers: productOffers },
    });
  });

  it.each([
    ["no market queries", { listingQuery: "x", attributes: "" }],
    ["market queries not an array", productOutput({ marketQueries: "a" })],
    ["a market query not a string", productOutput({ marketQueries: [1] })],
    ["no listing query", productOutput({ listingQuery: undefined })],
    ["no attributes", productOutput({ attributes: 1 })],
    ["no object", "Nie wiem"],
    ["null", null],
  ])("returns undefined and skips the valuation when the product stage returns %s", async (_, invalid) => {
    const { analyzer, run, getOffers, logger } = setup([invalid]);

    await expect(analyzer.getAnalysis(ad)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(1);
    expect(getOffers).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "product",
      answer: invalid,
    });
  });

  it("accepts a null sale", async () => {
    const { analyzer } = setup([productOutput(), valuationOutput({ sale: null })]);

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual(
      expect.objectContaining({ output: expect.objectContaining({ sale: null }) })
    );
  });

  it.each([
    ["no sale", { price: [], estimate: [], reasoning: "?" }],
    ["a sale not a number", valuationOutput({ sale: "300" })],
    ["a price not a number", valuationOutput({ price: ["299"] })],
    ["no estimate", valuationOutput({ estimate: undefined })],
    ["no reasoning", valuationOutput({ reasoning: undefined })],
    ["a placeholder reasoning", valuationOutput({ reasoning: " placeholder " })],
    ["a two-word reasoning", valuationOutput({ reasoning: "Brak ofert." })],
    ["null", null],
  ])("returns undefined when the valuation stage returns %s twice", async (_, invalid) => {
    const { analyzer, run, logger } = setup([productOutput(), invalid, invalid]);

    await expect(analyzer.getAnalysis(ad)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(3);
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "valuation",
      answer: invalid,
    });
  });

  it("retries the valuation stage once with the same prompt when its answer is invalid", async () => {
    const invalid = valuationOutput({ reasoning: "placeholder" });
    const { analyzer, run, logger } = setup([productOutput(), invalid, valuationOutput()]);

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual(
      expect.objectContaining({ output: expect.objectContaining(valuationOutput()) })
    );
    expect(run).toHaveBeenCalledTimes(3);
    expect(run.mock.calls[2]).toEqual(run.mock.calls[1]);
    expect(logger.warn).toHaveBeenCalledWith(
      "AmazonDealCheckAnalyzer",
      "Deal check of B000TEST01 retried the valuation stage",
      { asin: "B000TEST01", answer: invalid }
    );
    expect(logger.error).not.toHaveBeenCalled();
  });
});
