import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmazonDealCheckAnalyzer } from "@/modules/marketplaces/amazon/services/AmazonDealCheckAnalyzer";
import {
  AMAZON_DEAL_CHECK_FILTER_PROMPT,
  AMAZON_DEAL_CHECK_FILTER_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-filter-prompt";
import {
  AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
  AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-product-prompt";
import {
  AMAZON_DEAL_CHECK_VALUATION_PROMPT,
  AMAZON_DEAL_CHECK_VALUATION_SCHEMA,
} from "@/modules/marketplaces/amazon/helpers/deal-check-valuation-prompt";
import { buildAd } from "../../../../../support/factories";
import { fakeSystemLogService } from "../../../../../support/fakes";

const productOutput = (queries: unknown = ["Logitech 910-006559"]) => ({ queries });
const filterOutput = (offers: unknown = [1, 2, 3]) => ({ offers });
const valuationOutput = (overrides: object = {}) => ({
  offers: [
    { offer: 1, quantity: 1, match: 5, quality: 4 },
    { offer: 2, quantity: 1, match: 3, quality: 5 },
  ],
  quantity: 1,
  unit: "szt.",
  estimate: [320],
  reasoning: "Oferty zgodne z szacunkiem.",
  ...overrides,
});

const ceneo = [
  { name: "Logitech MX Master 3S Grafitowy", price: 299, marketplace: "empik", image: "https://img/c1", recentlyBought: 5 },
  { name: "Etui na mysz Logitech", price: 39, marketplace: "allegro" },
];
const skapiec = [
  { name: "Logitech MX Master 3S 910-006559", price: 310, marketplace: "xkom", image: "https://img/s1", recentlyBought: 3 },
];
const allegro = [
  {
    name: "Logitech MX Master 3S",
    price: 289,
    marketplace: "allegro",
    url: "https://allegro.pl/oferta/1",
    rating: { average: 4.9, count: 11 },
    recentlyBought: 20,
    offerCount: 7,
  },
];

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

const setup = (outputs: unknown[] = [productOutput(), filterOutput(), valuationOutput()], results: Outputs = {}) => {
  const run = vi.fn();
  outputs.forEach((output, index) => run.mockResolvedValueOnce({ output, usage: { turns: index + 1 } }));
  const {
    details: amazon = details,
    ceneo: ceneoOutput = { offers: ceneo },
    skapiec: skapiecOutput = { offers: skapiec },
    allegro: allegroOutput = { offers: allegro },
  } = results;
  const outputsBySite: Record<string, unknown> = {
    amazon,
    ceneo: ceneoOutput,
    skapiec: skapiecOutput,
    allegro: allegroOutput,
  };
  const request = vi.fn(async (site: string) => outputsBySite[site]);
  const logger = fakeSystemLogService();
  const analyzer = new AmazonDealCheckAnalyzer({ run } as never, { request } as never, logger.service);
  return { analyzer, run, request, logger };
};

const noOffers = { ceneo: { offers: [] }, skapiec: null, allegro: { offers: [] } };
const ad = buildAd({ asin: "B000TEST01", name: "Logitech MX Master 3S" });
const productPrompt = [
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
].join("\n");

const getImage = (image?: string) => (image ? [{ url: image }] : []);
const product = (image = ad.image) => {
  return ["Dzisiejsza data: 2026-12-21", "<produkt>", productPrompt, ...getImage(image), "</produkt>"];
};
const offer = (nr: number, lines: string[], image?: string) => {
  return [`<oferta nr="${nr}">`, ...lines, ...getImage(image), "</oferta>"];
};
const etuiLines = ["Nazwa: Etui na mysz Logitech", "Cena: 39 zł", "Sklep: allegro", "Serwis: Ceneo"];
const allegroLines = [
  "Nazwa: Logitech MX Master 3S",
  "Cena: 289 zł",
  "Sklep: allegro",
  "Serwis: Allegro",
  "Ocena: 4.9/5 (11 opinii)",
  "Kupione w ostatnich 30 dniach: 20",
  "Liczba ofert produktu: 7",
];
const ceneoLines = ["Nazwa: Logitech MX Master 3S Grafitowy", "Cena: 299 zł", "Sklep: empik", "Serwis: Ceneo", "Kupione w ostatnich 90 dniach: 5"];
const skapiecLines = ["Nazwa: Logitech MX Master 3S 910-006559", "Cena: 310 zł", "Sklep: xkom", "Serwis: Skąpiec"];

describe("AmazonDealCheckAnalyzer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00Z"), toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the queue for the amazon.pl details and sends them with title and category to the product stage", async () => {
    const { analyzer, run, request } = setup();

    await analyzer.getAnalysis(ad);

    expect(request).toHaveBeenCalledWith("amazon", "details", { asin: "B000TEST01", tld: "pl" });
    expect(run.mock.calls[0]).toEqual([
      productPrompt,
      AMAZON_DEAL_CHECK_PRODUCT_PROMPT,
      AMAZON_DEAL_CHECK_PRODUCT_SCHEMA,
      { model: "sonnet", effort: "low" },
    ]);
  });

  it("sends the first Amazon GTIN, a GTIN-14 shortened to the EAN-13 and a UPC as given", async () => {
    const run = async (gtin: string) => {
      const { analyzer, run } = setup(undefined, { details: { ...noDetails, gtin } });
      await analyzer.getAnalysis(ad);
      return run.mock.calls[0][0];
    };

    expect(await run("04055744021350, 04059433816418")).toMatch(/\nGTIN: 4055744021350$/);
    expect(await run("197737124694")).toMatch(/\nGTIN: 197737124694$/);
  });

  it("sends the size, capacity and GTIN found without the product condition", async () => {
    const used = { ...noDetails, size: "M", capacity: "128 GB", gtin: "00697003831139", used: true };
    const { analyzer, run } = setup(undefined, { details: used });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[0][0]).toMatch(
      /Szczegóły produktu z Amazona:\nRozmiar: M\nPojemność: 128 GB\nGTIN: 0697003831139$/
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

  it("asks Ceneo, Skąpiec and Allegro at once with the trimmed query", async () => {
    const { analyzer, request } = setup([productOutput([" Logitech 910-006559 "]), filterOutput(), valuationOutput()]);
    const pending: string[] = [];
    request.mockImplementation((site: string) => {
      if (site === "amazon") return Promise.resolve(details);
      pending.push(site);
      return new Promise(() => {});
    });

    void analyzer.getAnalysis(ad);

    await vi.waitFor(() => expect(pending).toEqual(["ceneo", "skapiec", "allegro"]));
    for (const site of pending) {
      expect(request).toHaveBeenCalledWith(site, "search", { query: "Logitech 910-006559" });
    }
  });

  it("searches every site with each distinct query, at most two, and keeps an offer both found once", async () => {
    const queries = ["Logitech 910-006559", " Logitech 910-006559", "Logitech MX Master 3S", "Logitech mysz"];
    const { analyzer, run, request } = setup([productOutput(queries), filterOutput(), valuationOutput()]);

    const analysis = await analyzer.getAnalysis(ad);

    expect(request).toHaveBeenCalledTimes(7);
    for (const site of ["ceneo", "skapiec", "allegro"]) {
      expect(request).toHaveBeenCalledWith(site, "search", { query: "Logitech 910-006559" });
      expect(request).toHaveBeenCalledWith(site, "search", { query: "Logitech MX Master 3S" });
    }
    expect(analysis?.sources.offers).toHaveLength(4);
    expect(analysis?.output.queries).toEqual(["Logitech 910-006559", "Logitech MX Master 3S"]);
  });

  it("sends only the Amazon image and the offer images, each in its tag, to the filter stage, uncached", async () => {
    const { analyzer, run } = setup();

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[1]).toEqual([
      [
        "<produkt>",
        { url: ad.image },
        "</produkt>",
        ...offer(1, [], "https://img/c1"),
        ...offer(3, [], "https://img/s1"),
      ],
      AMAZON_DEAL_CHECK_FILTER_PROMPT,
      AMAZON_DEAL_CHECK_FILTER_SCHEMA,
      { model: "haiku", effort: "low", cached: false },
    ]);
  });

  const allOffers = [
    ...offer(1, ceneoLines, "https://img/c1"),
    ...offer(2, etuiLines),
    ...offer(3, skapiecLines, "https://img/s1"),
    ...offer(4, allegroLines),
  ];

  it("skips the filter and sends every offer to the valuation stage when the Amazon product has no image", async () => {
    const { analyzer, run } = setup([productOutput(), valuationOutput()]);

    await analyzer.getAnalysis({ ...ad, image: "" });

    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toEqual([...product(""), ...allOffers]);
  });

  it("skips the filter when no offer has an image", async () => {
    const { analyzer, run } = setup([productOutput(), valuationOutput()], { ...noOffers, allegro: { offers: allegro } });

    await analyzer.getAnalysis(ad);

    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toEqual([...product(), ...offer(1, allegroLines)]);
  });

  it("sends the date, the product and each offer in its tag with its image, in search order, to the valuation stage", async () => {
    const { analyzer, run } = setup([productOutput(), filterOutput([3, 9]), valuationOutput()]);

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[2]).toEqual([
      [...product(), ...offer(1, etuiLines), ...offer(2, skapiecLines, "https://img/s1"), ...offer(3, allegroLines)],
      AMAZON_DEAL_CHECK_VALUATION_PROMPT,
      AMAZON_DEAL_CHECK_VALUATION_SCHEMA,
    ]);
  });

  it("sends the offer parameters and every offer image to the valuation stage", async () => {
    const found = {
      name: "P",
      price: 1,
      image: "https://img/1",
      additionalImages: ["https://img/2", "https://img/3"],
      parameters: [
        { name: "Liczba sztuk", values: ["2"] },
        { name: "Kolor", values: ["czarny", "biały"] },
      ],
    };
    const { analyzer, run } = setup([productOutput(), filterOutput([1]), valuationOutput()], {
      ...noOffers,
      ceneo: { offers: [found] },
    });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[2][0].slice(product().length)).toEqual([
      '<oferta nr="1">',
      "Nazwa: P",
      "Cena: 1 zł",
      "Serwis: Ceneo",
      "Parametry:",
      "- Liczba sztuk: 2",
      "- Kolor: czarny, biały",
      { url: "https://img/1" },
      { url: "https://img/2" },
      { url: "https://img/3" },
      "</oferta>",
    ]);
  });

  it("sends at most the first 10 offers in search order to the valuation stage", async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `P${i}`, price: 100 - i }));
    const { analyzer, run } = setup([productOutput(), valuationOutput()], { ...noOffers, ceneo: { offers: many } });

    await analyzer.getAnalysis(ad);

    expect(run.mock.calls[1][0].slice(product().length)).toEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((i) => {
        return offer(i + 1, [`Nazwa: P${i}`, `Cena: ${100 - i} zł`, "Serwis: Ceneo"]);
      })
    );
  });

  it("returns the offers the valuation kept, each once, with the outputs, usages and every offer found", async () => {
    const kept = [2, 2, 0, 7].map((offer) => ({ offer, quantity: 2, match: 73, quality: 4 }));
    const { analyzer } = setup([productOutput(), filterOutput([1, 3, 4]), valuationOutput({ offers: kept })]);

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual({
      output: {
        queries: ["Logitech 910-006559"],
        quantity: 1,
        unit: "szt.",
        estimate: [320],
        reasoning: "Oferty zgodne z szacunkiem.",
      },
      offers: [{ ...ceneo[1], site: "Ceneo", quantity: 2, match: 3.5, quality: 0 }],
      usage: { product: { turns: 1 }, filter: { turns: 2 }, valuation: { turns: 3 } },
      sources: {
        details,
        offers: [
          { ...ceneo[0], site: "Ceneo" },
          { ...ceneo[1], site: "Ceneo" },
          { ...skapiec[0], site: "Skąpiec" },
          { ...allegro[0], site: "Allegro" },
        ],
        filtered: [1, 3, 4],
        candidates: [1, 2, 3, 4],
      },
    });
  });

  it("stores no filter answer and every offer as candidates when the filter did not run", async () => {
    const { analyzer } = setup([productOutput(), valuationOutput()]);

    const analysis = await analyzer.getAnalysis({ ...ad, image: "" });

    expect(analysis?.sources).toEqual(expect.objectContaining({ filtered: null, candidates: [1, 2, 3, 4] }));
  });

  it("sends brak ofert when the filter kept none", async () => {
    const { analyzer, run } = setup([productOutput(), filterOutput([]), valuationOutput({ offers: [] })], {
      ...noOffers,
      skapiec: { offers: skapiec },
    });

    const analysis = await analyzer.getAnalysis(ad);

    expect(run.mock.calls[2][0]).toEqual([...product(), "brak ofert"]);
    expect(analysis?.offers).toEqual([]);
  });

  it.each([
    ["no queries", []],
    ["a blank query", [" "]],
  ])("asks no site and skips the filter for %s", async (_, query) => {
    const { analyzer, run, request } = setup([productOutput(query), valuationOutput({ offers: [] })]);

    const analysis = await analyzer.getAnalysis(ad);

    expect(request).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][1]).toBe(AMAZON_DEAL_CHECK_VALUATION_PROMPT);
    expect(analysis?.output.queries).toEqual([]);
    expect(analysis?.usage).toEqual({ product: { turns: 1 }, valuation: { turns: 2 } });
  });

  it("skips the filter when no site found an offer", async () => {
    const { analyzer, run } = setup([productOutput(), valuationOutput({ offers: [] })], noOffers);

    await analyzer.getAnalysis(ad);

    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toEqual([...product(), "brak ofert"]);
  });

  it.each([
    ["queries not strings", { queries: [1] }],
    ["queries not a list", { queries: "Logitech" }],
    ["no queries", {}],
    ["no object", "Nie wiem"],
    ["null", null],
  ])("returns undefined and skips the search when the product stage returns %s", async (_, invalid) => {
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

  it.each([
    ["numbers not integers", filterOutput([1.5])],
    ["no numbers", {}],
    ["null", null],
  ])("returns undefined and skips the valuation when the filter stage returns %s", async (_, invalid) => {
    const { analyzer, run, logger } = setup([productOutput(), invalid]);

    await expect(analyzer.getAnalysis(ad)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "filter",
      answer: invalid,
    });
  });

  it.each([
    ["no offers", valuationOutput({ offers: undefined })],
    ["offer numbers", valuationOutput({ offers: [1, 2] })],
    ["an offer number not an integer", valuationOutput({ offers: [{ offer: 1.5, quantity: 1 }] })],
    ["an offer without quantity", valuationOutput({ offers: [{ offer: 1 }] })],
    ["an offer quantity of 0", valuationOutput({ offers: [{ offer: 1, quantity: 0, match: 5, quality: 5 }] })],
    ["an offer without match", valuationOutput({ offers: [{ offer: 1, quantity: 1, quality: 5 }] })],
    ["an offer match of -1", valuationOutput({ offers: [{ offer: 1, quantity: 1, match: -1, quality: 5 }] })],
    ["an offer quality of 101", valuationOutput({ offers: [{ offer: 1, quantity: 1, match: 5, quality: 101 }] })],
    ["an offer quality not an integer", valuationOutput({ offers: [{ offer: 1, quantity: 1, match: 5, quality: 50.5 }] })],
    ["no quantity", valuationOutput({ quantity: undefined })],
    ["a quantity not a number", valuationOutput({ quantity: "1" })],
    ["no unit", valuationOutput({ unit: undefined })],
    ["an unknown unit", valuationOutput({ unit: "kg" })],
    ["no estimate", valuationOutput({ estimate: undefined })],
    ["no reasoning", valuationOutput({ reasoning: undefined })],
    ["a placeholder reasoning", valuationOutput({ reasoning: " placeholder " })],
    ["a two-word reasoning", valuationOutput({ reasoning: "Brak ofert." })],
    ["null", null],
  ])("returns undefined when the valuation stage returns %s twice", async (_, invalid) => {
    const { analyzer, run, logger } = setup([productOutput(), filterOutput(), invalid, invalid]);

    await expect(analyzer.getAnalysis(ad)).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(4);
    expect(logger.error).toHaveBeenCalledWith("AmazonDealCheckAnalyzer", "Deal check of B000TEST01 returned no answer", {
      asin: "B000TEST01",
      stage: "valuation",
      answer: invalid,
    });
  });

  it("retries the valuation stage once with the same input when its answer is invalid", async () => {
    const invalid = valuationOutput({ reasoning: "placeholder" });
    const { analyzer, run, logger } = setup([productOutput(), filterOutput(), invalid, valuationOutput()]);

    await expect(analyzer.getAnalysis(ad)).resolves.toEqual(
      expect.objectContaining({ output: expect.objectContaining({ estimate: [320] }) })
    );
    expect(run).toHaveBeenCalledTimes(4);
    expect(run.mock.calls[3]).toEqual(run.mock.calls[2]);
    expect(logger.warn).toHaveBeenCalledWith(
      "AmazonDealCheckAnalyzer",
      "Deal check of B000TEST01 retried the valuation stage",
      { asin: "B000TEST01", answer: invalid }
    );
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("sends every offer to the valuation stage when the filter call fails", async () => {
    const { analyzer, run, logger } = setup([productOutput()]);
    const error = new Error("Claude CLI failed: could not fetch image");
    run.mockRejectedValueOnce(error).mockResolvedValueOnce({ output: valuationOutput(), usage: { turns: 3 } });

    const analysis = await analyzer.getAnalysis(ad);

    expect(run).toHaveBeenCalledTimes(3);
    expect(run.mock.calls[2][0]).toEqual([...product(), ...allOffers]);
    expect(analysis?.usage).toEqual({ product: { turns: 1 }, valuation: { turns: 3 } });
    expect(logger.warn).toHaveBeenCalledWith(
      "AmazonDealCheckAnalyzer",
      "Deal check of B000TEST01 skipped the filter stage",
      { asin: "B000TEST01", error }
    );
  });

  it("repeats the valuation stage without images when the call with images fails", async () => {
    const { analyzer, run, logger } = setup([productOutput(), filterOutput()]);
    const error = new Error("Claude CLI failed: could not fetch image");
    run.mockRejectedValueOnce(error).mockResolvedValueOnce({ output: valuationOutput(), usage: { turns: 3 } });

    await expect(analyzer.getAnalysis(ad)).resolves.toBeDefined();
    expect(run.mock.calls[3][0]).toEqual(run.mock.calls[2][0].filter((part: unknown) => typeof part === "string"));
    expect(logger.warn).toHaveBeenCalledWith(
      "AmazonDealCheckAnalyzer",
      "Deal check of B000TEST01 ran the valuation stage without images",
      { asin: "B000TEST01", error }
    );
  });

  it("sends small Allegro and Ceneo images to the filter stage and the found size to the valuation stage", async () => {
    const found = ["https://a.allegroimg.com/s360/1/A", "https://image.ceneostatic.pl/data/products/1/f-a.jpg"];
    const offers = found.map((image, index) => ({ name: `P${index}`, price: index + 1, image }));
    const { analyzer, run } = setup([productOutput(), filterOutput([1, 2]), valuationOutput()], {
      ...noOffers,
      ceneo: { offers },
    });

    await analyzer.getAnalysis(ad);

    const getUrls = (call: number) => run.mock.calls[call][0].flatMap((part: { url?: string }) => part.url ?? []).slice(1);
    expect(getUrls(1)).toEqual([
      "https://a.allegroimg.com/s128/1/A",
      "https://image.ceneostatic.pl/data/products/1/t-a.jpg",
    ]);
    expect(getUrls(2)).toEqual(found);
  });

  it("rethrows a failed valuation call without images", async () => {
    const { analyzer, run } = setup([productOutput()], { ...noOffers, allegro: { offers: allegro } });
    run.mockRejectedValueOnce(new Error("limit reached"));

    await expect(analyzer.getAnalysis({ ...ad, image: "" })).rejects.toThrow("limit reached");
    expect(run).toHaveBeenCalledTimes(2);
  });
});
