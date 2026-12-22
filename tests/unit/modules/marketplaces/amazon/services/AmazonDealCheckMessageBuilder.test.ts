import { describe, expect, it } from "vitest";
import { AmazonAdMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonAdMessageBuilder";
import { AmazonDealCheckMessageBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckMessageBuilder";
import { DealCheckAnalysis, DealCheckAnswer, DealCheckValuedOffer } from "@/modules/marketplaces/amazon/types/deal-check";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output";
import { buildAd } from "../../../../../support/factories";

const ad = buildAd({ asin: "B0FVXQYZLM", name: "Uchwyt" });
const countries = ["countries"];
const answer = (overrides: Partial<DealCheckAnswer> = {}): DealCheckAnswer => ({
  verdict: "KUPUJ",
  queries: ["witz sport case"],
  quantity: 1,
  unit: "szt.",
  estimate: [30, 70],
  reasoning: "Oferty zgodne z szacunkiem.",
  price: 70.4,
  sale: 65.35,
  cost: 5.2,
  profit: 53,
  roi: 1000,
  commission: 11,
  ...overrides,
});
const offer = (overrides: Partial<DealCheckValuedOffer> = {}): DealCheckValuedOffer => ({
  name: "Witz",
  price: 70.16,
  url: "https://allegro.pl/oferta/1",
  site: "Allegro",
  quantity: 1,
  match: 5,
  credibility: 4,
  ...overrides,
});
const details = { brand: "Witz", model: "Sport Case", quantity: 1, used: false } as AmazonDetailsOutput;
const analysis = (offers: DealCheckValuedOffer[] = [offer()], sourceDetails: AmazonDetailsOutput | null = details) =>
  ({ offers, sources: { details: sourceDetails, offers: [] } }) as unknown as DealCheckAnalysis;
const adBuilder = new AmazonAdMessageBuilder();
const build = (a = answer(), an = analysis()) => new AmazonDealCheckMessageBuilder().build(ad, countries, a, an);

const offersSection = (...lines: string[]) => ["-# Serwis / Cena / Ilość / Zgodność / Wiarygodność", ...lines].join("\n");

describe("AmazonDealCheckMessageBuilder", () => {
  it("builds the ad message with the verdict, details, valuation, offers and search query", () => {
    expect(build()).toEqual(
      adBuilder.build(ad, {
        header: "<:check:1584846573450432554>\u2002**KUPUJ**",
        details: ["B0FVXQYZLM", "Witz", "Sport Case", "1 szt."],
        countries,
        sections: [
          "Wycena: **65.35 PLN**\nSzacunek AI: 30.00 – 70.00 PLN",
          offersSection("[<:allegro:1584865629779923035> \u200970.16 PLN](https://allegro.pl/oferta/1)\u20021 szt.\u20025/5\u20024/5"),
        ],
        query: "witz sport case",
      })
    );
  });

  it("marks a MOŻE verdict with the question icon", () => {
    expect(JSON.stringify(build(answer({ verdict: "MOŻE" })))).toContain("<:question:1584846577284030464>\u2002**MOŻE**");
  });

  it("shows only the ASIN and the quantity without product details", () => {
    const message = build(answer({ quantity: 500, unit: "g" }), analysis([offer({ quantity: 250 })], null));

    expect(JSON.stringify(message)).toContain("-# B0FVXQYZLM • 500 g");
    expect(JSON.stringify(message)).toContain("\u2002250 g\u2002");
  });

  it("leaves out a missing sale price and prints a single estimate without a range", () => {
    const message = build(answer({ sale: null, estimate: [40] }), analysis([]));

    expect(message).toEqual(
      adBuilder.build(ad, {
        header: "<:check:1584846573450432554>\u2002**KUPUJ**",
        details: ["B0FVXQYZLM", "Witz", "Sport Case", "1 szt."],
        countries,
        sections: ["Szacunek AI: 40.00 PLN"],
        query: "witz sport case",
      })
    );
  });

  it("leaves out the valuation without a sale price and an estimate", () => {
    const message = build(answer({ sale: null, estimate: [] }), analysis([]));

    expect(message).toEqual(
      adBuilder.build(ad, {
        header: "<:check:1584846573450432554>\u2002**KUPUJ**",
        details: ["B0FVXQYZLM", "Witz", "Sport Case", "1 szt."],
        countries,
        sections: [],
        query: "witz sport case",
      })
    );
  });

  it("lists the cheapest offer of Allegro, Ceneo and Skąpiec cheapest first, an offer without url without a link", () => {
    const offers = [
      offer({ price: 90 }),
      offer({ price: 20, site: "Ceneo", url: undefined }),
      offer({ price: 50, site: "eBay", url: "https://ebay.test/1" }),
      offer({ price: 25, site: "Ceneo", url: "https://ceneo.test/2" }),
      offer({ price: 30, site: "Skąpiec", url: "https://skapiec.test/1", quantity: 2, match: 3, credibility: 5 }),
    ];

    expect(JSON.stringify(build(answer(), analysis(offers)))).toContain(
      JSON.stringify(
        offersSection(
          "<:ceneo:1584865632405430286> \u200920.00 PLN\u20021 szt.\u20025/5\u20024/5",
          "[<:skapiec:1584865636260126921> \u200930.00 PLN](https://skapiec.test/1)\u20022 szt.\u20023/5\u20025/5",
          "[<:allegro:1584865629779923035> \u200990.00 PLN](https://allegro.pl/oferta/1)\u20021 szt.\u20025/5\u20024/5"
        )
      )
    );
  });

  it("fills a missing site with the cheapest other offers, an unknown site by name", () => {
    const offers = [
      offer({ price: 40 }),
      offer({ price: 30, site: "Ceneo", url: "https://ceneo.test/2" }),
      offer({ price: 20, site: "eBay", url: "https://ebay.test/1" }),
      offer({ price: 10, site: "Ceneo", url: "https://ceneo.test/1" }),
    ];

    expect(JSON.stringify(build(answer(), analysis(offers)))).toContain(
      JSON.stringify(
        offersSection(
          "[<:ceneo:1584865632405430286> \u200910.00 PLN](https://ceneo.test/1)\u20021 szt.\u20025/5\u20024/5",
          "[eBay \u200920.00 PLN](https://ebay.test/1)\u20021 szt.\u20025/5\u20024/5",
          "[<:allegro:1584865629779923035> \u200940.00 PLN](https://allegro.pl/oferta/1)\u20021 szt.\u20025/5\u20024/5"
        )
      )
    );
  });

  it("drops offer links, the most expensive first, until the texts fit 4000 characters", () => {
    const longAd = buildAd({ asin: "B0FVXQYZLM", name: "x".repeat(512) });
    const url = (n: number) => `https://www.ceneo.pl/${n}?${"a".repeat(1200)}`;
    const offers = [1, 2, 3].map((n) => offer({ price: n, site: "Ceneo", url: url(n) }));

    const message = new AmazonDealCheckMessageBuilder().build(longAd, countries, answer(), analysis(offers));
    const text = JSON.stringify(message);

    expect(text).toContain(url(1));
    expect(text).toContain(url(2));
    expect(text).not.toContain(url(3));
  });

  it("searches for the ad name without a query", () => {
    expect(build(answer({ queries: [] })).components?.[1]).toEqual(
      adBuilder.build(ad, { countries, query: "Uchwyt" }).components?.[1]
    );
  });
});
