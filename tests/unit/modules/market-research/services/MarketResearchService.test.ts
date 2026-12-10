import { describe, expect, it, vi } from "vitest";
import { MarketResearchService } from "@/modules/market-research/services/MarketResearchService";
import { fakeSystemLogService } from "../../../../support/fakes";

const offer = (name: string) => ({ name, price: 10 });

// Pages are named after the query; each parser maps the page to its offers.
const setup = (
  pages: Record<string, string | Error>,
  offers: Record<string, ReturnType<typeof offer>[]> = {},
  isBlocked = vi.fn(() => false)
) => {
  const getHtml = vi.fn(async (url: string) => {
    const page = pages[url] ?? "empty";
    if (page instanceof Error) throw page;
    return page;
  });
  const getOffers = (html: string) => offers[html] ?? [];
  const logger = fakeSystemLogService();
  const service = new MarketResearchService(
    { getHtml } as never,
    { getOffers, isBlocked } as never,
    { getOffers } as never,
    logger.service
  );
  return { service, getHtml, warn: logger.warn };
};

const ceneo = (query: string) => `https://www.ceneo.pl/;szukaj-${query}`;
const skapiec = (query: string) => `https://www.skapiec.pl/szukaj?query=${query}`;

describe("MarketResearchService", () => {
  it("searches both sites with the first query", async () => {
    const { service, getHtml } = setup(
      { [ceneo("Logitech+910-006559")]: "c1", [skapiec("Logitech+910-006559")]: "s1" },
      { c1: [offer("C")], s1: [offer("S")] }
    );

    await expect(service.getOffers(["Logitech 910-006559", "second"])).resolves.toEqual({
      ceneo: [offer("C")],
      skapiec: [offer("S")],
    });
    expect(getHtml.mock.calls.map(([url]) => url)).toEqual([
      ceneo("Logitech+910-006559"),
      skapiec("Logitech+910-006559"),
    ]);
  });

  it("encodes the words of the query", async () => {
    const { service, getHtml } = setup({});

    await service.getOffers(["Ząb & co"]);

    expect(getHtml.mock.calls[0][0]).toBe(ceneo("Z%C4%85b+%26+co"));
  });

  it("passes the Ceneo block check to the fetcher and none for Skąpiec", async () => {
    const isBlocked = vi.fn(() => true);
    const { service, getHtml } = setup({}, {}, isBlocked);

    await service.getOffers(["a"]);

    const [[, ceneoCheck], [, skapiecCheck]] = getHtml.mock.calls as unknown as [string, (html: string) => boolean][];
    expect(ceneoCheck("<html>")).toBe(true);
    expect(isBlocked).toHaveBeenCalledWith("<html>");
    expect(skapiecCheck).toBeUndefined();
  });

  it("tries the next query when a site returns no offers", async () => {
    const { service, getHtml } = setup(
      { [ceneo("b")]: "c2", [skapiec("a")]: "s1" },
      { c2: [offer("C")], s1: [offer("S")] }
    );

    await expect(service.getOffers(["a", "b"])).resolves.toEqual({ ceneo: [offer("C")], skapiec: [offer("S")] });
    expect(getHtml.mock.calls.map(([url]) => url)).not.toContain(skapiec("b"));
  });

  it("returns [] after all queries come back empty and for no queries", async () => {
    const { service } = setup({});

    await expect(service.getOffers(["a", "b"])).resolves.toEqual({ ceneo: [], skapiec: [] });
    await expect(service.getOffers([])).resolves.toEqual({ ceneo: [], skapiec: [] });
  });

  it("tries the next query after a failed one and logs a warning", async () => {
    const error = new Error("403");
    const { service, warn } = setup({ [skapiec("a")]: error, [skapiec("b")]: "s2" }, { s2: [offer("S")] });

    await expect(service.getOffers(["a", "b"])).resolves.toEqual({ ceneo: [], skapiec: [offer("S")] });
    expect(warn).toHaveBeenCalledWith("MarketResearchService", "Searching Skąpiec failed", { query: "a", error });
  });

  it("returns null for a site when every query failed", async () => {
    const error = new Error("403");
    const { service, warn } = setup(
      { [ceneo("a")]: "c1", [skapiec("a")]: error, [skapiec("b")]: error },
      { c1: [offer("C")] }
    );

    await expect(service.getOffers(["a", "b"])).resolves.toEqual({ ceneo: [offer("C")], skapiec: null });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("returns [] when some queries failed and the rest came back empty", async () => {
    const { service } = setup({ [ceneo("a")]: new Error("timeout") });

    await expect(service.getOffers(["a", "b"])).resolves.toEqual({ ceneo: [], skapiec: [] });
  });
});
