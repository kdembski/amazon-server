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
import { SearchOffers } from "@/modules/on-demand/types/search-offer";
import { buildAd } from "../../../../../support/factories";
import { fakeSystemLogService } from "../../../../../support/fakes";

const productOutput = (overrides: object = {}) => ({
  listingQuery: "logitech mx master 3s",
  marketQuery: { query: "Logitech 910-006559", requiredWords: ["Logitech", "910-006559"], excludedWords: ["etui"] },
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
const productOffers: SearchOffers = {
  ceneo: [
    { name: "Logitech MX Master 3S Grafitowy", price: 299 },
    { name: "Logitech MX Master 3S", price: 310, marketplace: "empik" },
  ],
  skapiec: [{ name: "Logitech MX Master 3S Grafitowy 910-007501", price: 299, marketplace: "allegro", offers: 16 }],
  allegro: [{ name: "Logitech MX Master 3S", price: 289, marketplace: "allegro", url: "https://allegro.pl/oferta/1" }],
};

const details = {
  brand: "Logitech",
  model: "MX Master 3S",
  quantity: 1,
  used: false,
  color: "Grafitowy",
  size: null,
  weight: "141 g",
  capacity: null,
  gtin: null,
  other: "Producent: Logitech; Cicha mysz",
};

const noDetails = {
  brand: null,
  model: null,
  quantity: null,
  used: false,
  color: null,
  size: null,
  weight: null,
  capacity: null,
  gtin: null,
  other: "",
};

type Outputs = { details?: unknown; ceneo?: unknown; skapiec?: unknown; allegro?: unknown };

const setup = (outputs: unknown[] = [productOutput(), valuationOutput()], results: Outputs = {}) => {
  const run = vi.fn();
  outputs.forEach((output, index) => {
    run.mockResolvedValueOnce({ output, usage: index ? valuationUsage : productUsage });
  });
  const { details: amazon = details } = results;
  const {
    ceneo = { offers: productOffers.ceneo },
    skapiec = { offers: productOffers.skapiec },
    allegro = { offers: productOffers.allegro },
  } = results;
  const request = vi.fn(async (site: string) => ({ amazon, ceneo, skapiec, allegro })[site]);
  const logger = fakeSystemLogService();
  const analyzer = new AmazonDealCheckAnalyzer({ run } as never, { request } as never, logger.service);
  return { analyzer, run, request, logger };
};

const ad = buildAd({ asin: "B000TEST01", name: "Logitech MX Master 3S" });

describe("AmazonDealCheckAnalyzer", () => {
  it("asks the queue for the amazon.pl details and sends them with title and category to the product stage without the image", async () => {
    const { analyzer, run, request } = setup();

    await analyzer.getAnalysis(ad);

    expect(request).toHaveBeenCalledWith("amazon", "details", { asin: "B000TEST01", tld: "pl" });
    const [prompt, systemPrompt, schema, imageUrl] = run.mock.calls[0];
    expect(prompt).toBe(
      [
        "Tytuł: Logitech MX Master 3S",
        "ASIN: B000TEST01",
        `Kategoria: ${ad.category.name}`,
        "Szczegóły produktu z Amazona:",
        "Marka: Logitech",
        "Model: MX Master 3S",
        "Liczba sztuk: 1",
        "Kolor: Grafitowy",
        "Waga: 141 g",
        "Pozostałe: Producent: Logitech; Cicha mysz",
        "Stan: nowy",
      ].join("\n")
    );
    expect(systemPrompt).toBe(AMAZON_DEAL_CHECK_PRODUCT_PROMPT);
    expect(schema).toBe(AMAZON_DEAL_CHECK_PRODUCT_SCHEMA);
    expect(imageUrl).toBeUndefined();
  });

  it("sends the size, capacity and GTIN found and a used product", async () => {
    const used = { ...noDetails, size: "M", capacity: "128 GB", gtin: "00697003831139", used: true };
    const { analyzer, run } = setup(undefined, { details: used });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toContain(
      "Szczegóły produktu z Amazona:\nRozmiar: M\nPojemność: 128 GB\nGTIN: 00697003831139\nStan: używany"
    );
  });

  it("uses brak danych when the details request gives no data", async () => {
    const { analyzer, run } = setup(undefined, { details: null });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toContain("Szczegóły produktu z Amazona:\nbrak danych");
  });

  it("uses brak danych and stores null details when the product page was missing", async () => {
    const { analyzer, run } = setup(undefined, { details: noDetails });

    const analysis = await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toContain("Szczegóły produktu z Amazona:\nbrak danych");
    expect(analysis?.sources.details).toBeNull();
  });

  it("asks Ceneo and Skąpiec with the cleaned query and its words", async () => {
    const marketQuery = { query: " A ", requiredWords: [" x ", "", "x", "y"], excludedWords: [" etui ", "", "etui"] };
    const { analyzer, request } = setup([productOutput({ marketQuery }), valuationOutput()]);

    await analyzer.getAnalysis(ad);

    const input = { searches: [{ query: "A", requiredWords: ["x", "y"], excludedWords: ["etui"] }] };
    expect(request).toHaveBeenCalledWith("ceneo", "search", input);
    expect(request).toHaveBeenCalledWith("skapiec", "search", input);
  });

  it("asks Ceneo and Skąpiec at once and Allegro only after both gave no offers", async () => {
    const { analyzer, request } = setup();
    const pending: Record<string, (output: unknown) => void> = {};
    request.mockImplementation((site: string) => {
      if (site === "amazon") return Promise.resolve(details);
      return new Promise((resolve) => (pending[site] = resolve));
    });

    const analysis = analyzer.getAnalysis(ad);
    await vi.waitFor(() => expect(Object.keys(pending)).toEqual(["ceneo", "skapiec"]));
    pending.ceneo({ offers: [] });
    pending.skapiec(null);
    await vi.waitFor(() => expect(Object.keys(pending)).toEqual(["ceneo", "skapiec", "allegro"]));
    pending.allegro({ offers: productOffers.allegro });

    expect((await analysis)?.sources.offers).toEqual({ ceneo: [], skapiec: null, allegro: productOffers.allegro });
    const ceneoInput = (request.mock.calls as unknown[][]).find(([site]) => site === "ceneo")![2];
    expect(request).toHaveBeenLastCalledWith("allegro", "search", ceneoInput);
  });

  it.each([
    ["Ceneo", { skapiec: { offers: [] } }],
    ["Skąpiec", { ceneo: null }],
  ])("skips Allegro when %s has offers", async (_, results) => {
    const { analyzer, run, request } = setup(undefined, results);

    const analysis = await analyzer.getAnalysis(ad);

    expect(request).not.toHaveBeenCalledWith("allegro", "search", expect.anything());
    expect(analysis?.sources.offers).not.toHaveProperty("allegro");
    expect(run.mock.calls[1][0]).not.toContain("Allegro:");
  });

  it("sends the Allegro offers when Allegro was asked", async () => {
    const { analyzer, run } = setup(undefined, { ceneo: { offers: [] }, skapiec: { offers: [] } });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[1][0]).toContain(
      "Ceneo:\nbrak wyników\nSkąpiec:\nbrak wyników\nAllegro:\n- Logitech MX Master 3S: 289 zł (allegro)"
    );
  });

  it("sends the product prompt and the offers to the valuation stage without the image", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(ad);

    const [prompt, systemPrompt, schema, imageUrl] = run.mock.calls[1];
    expect(prompt).toBe(
      [
        run.mock.calls[0][0],
        "Oferty produktu:",
        "Ceneo:",
        "- Logitech MX Master 3S Grafitowy: 299 zł",
        "- Logitech MX Master 3S: 310 zł (empik)",
        "Skąpiec:",
        "- Logitech MX Master 3S Grafitowy 910-007501: 299 zł (allegro, 16 ofert)",
      ].join("\n")
    );
    expect(systemPrompt).toBe(AMAZON_DEAL_CHECK_VALUATION_PROMPT);
    expect(schema).toBe(AMAZON_DEAL_CHECK_VALUATION_SCHEMA);
    expect(imageUrl).toBeUndefined();
  });

  it("never excludes a word of the title", async () => {
    const marketQuery = { query: "Maped Study", requiredWords: ["maped"], excludedWords: ["Ołówk", "wkład"] };
    const { analyzer, request } = setup([productOutput({ marketQuery }), valuationOutput()]);

    await analyzer.getAnalysis(buildAd({ name: "Cyrkiel Maped Study 120 z ołówkiem" }));

    expect(request).toHaveBeenCalledWith("ceneo", "search", {
      searches: [{ query: "Maped Study", requiredWords: ["maped"], excludedWords: ["wkład"] }],
    });
  });

  it.each([
    ["no query", null],
    ["a blank query", { query: " ", requiredWords: [], excludedWords: [] }],
  ])("asks no site and sends brak wyników for %s", async (_, marketQuery) => {
    const { analyzer, run, request } = setup([productOutput({ marketQuery }), valuationOutput()]);

    await analyzer.getAnalysis(ad);

    expect(request).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[1][0]).toContain("Ceneo:\nbrak wyników\nSkąpiec:\nbrak wyników");
    expect(run.mock.calls[1][0]).not.toContain("Allegro:");
  });

  it("sends brak wyników and brak danych per site", async () => {
    const { analyzer, run } = setup(undefined, { ceneo: { offers: [] }, skapiec: null, allegro: null });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[1][0]).toContain("Ceneo:\nbrak wyników\nSkąpiec:\nbrak danych\nAllegro:\nbrak danych");
  });

  it("merges both stage outputs and usages and returns the fetched sources", async () => {
    const { analyzer } = setup();

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual({
      output: { ...productOutput(), ...valuationOutput() },
      usage: { product: productUsage, valuation: valuationUsage },
      sources: { details, offers: { ceneo: productOffers.ceneo, skapiec: productOffers.skapiec } },
    });
  });

  it.each([
    ["no market query", { listingQuery: "x" }],
    ["a market query not an object", productOutput({ marketQuery: "a" })],
    ["a market query without text", productOutput({ marketQuery: { query: 1, requiredWords: [], excludedWords: [] } })],
    ["a market query without required words", productOutput({ marketQuery: { query: "a", excludedWords: [] } })],
    ["a market query without excluded words", productOutput({ marketQuery: { query: "a", requiredWords: [] } })],
    ["no listing query", productOutput({ listingQuery: undefined })],
    ["no object", "Nie wiem"],
    ["null", null],
  ])("returns undefined and skips the valuation when the product stage returns %s", async (_, invalid) => {
    const { analyzer, run, request, logger } = setup([invalid]);

    await expect(analyzer.getAnalysis(ad)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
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
