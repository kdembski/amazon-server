import { describe, expect, it } from "vitest";
import { AmazonDealCheckEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckEmbedBuilder";
import { DealCheckAnswer } from "@/modules/marketplaces/amazon/types/deal-check";
import { SearchOffers } from "@/modules/on-demand/types/search-offer";

const answer = (overrides: Partial<DealCheckAnswer> = {}): DealCheckAnswer => ({
  verdict: "KUPUJ",
  listingQuery: "bosch gsr",
  marketQuery: { query: "bosch gsr", requiredWords: ["bosch"], excludedWords: [] },
  price: [289, 299.9],
  estimate: [280],
  sale: 289,
  cost: 89.4,
  profit: 167.81,
  roi: 187.7,
  commission: 11,
  reasoning: "",
  ...overrides,
});

const alert = {
  title: "Bosch drill",
  description: "B000TEST01",
  fields: [{ name: "🇩🇪 Niemcy", value: "[50.00 PLN](https://www.amazon.de/dp/B000TEST01)" }],
  footer: { text: "tools" },
};
const none: SearchOffers = { ceneo: null, skapiec: [], allegro: null };
const offer = (price: number, marketplace?: string) => ({
  name: "Bosch",
  price,
  marketplace,
  url: `https://s.test/${price}`,
});
const offers: SearchOffers = { ceneo: [offer(299, "allegro")], skapiec: null, allegro: null };
const gap = "  ";
const links = (words: string) => {
  return (
    `[Google](https://www.google.com/search?q=${words})${gap}` +
    `[Allegro](https://allegro.pl/listing?string=${words}&order=p)`
  );
};

describe("AmazonDealCheckEmbedBuilder", () => {
  const builder = new AmazonDealCheckEmbedBuilder();

  it("adds the verdict, the search links and the sale field to the alert", () => {
    expect(builder.build(alert, answer(), offers)).toEqual({
      author: { name: "✅ KUPUJ" },
      title: "Bosch drill",
      description: `B000TEST01${gap}${links("bosch+gsr")}`,
      fields: [alert.fields[0], { name: "Wycena: 289.00 zł", value: "-# [299.00 zł](https://s.test/299), 280.00 zł\\*" }],
      footer: { text: "tools" },
    });
  });

  it.each([
    ["MOŻE", "❔ MOŻE"],
    ["NIE", "❌ NIE"],
  ] as const)("names %s as the author %s", (verdict, name) => {
    expect(builder.build(alert, answer({ verdict }), none).author).toEqual({ name });
  });

  it("encodes the query in the Allegro listing and the Google search links", () => {
    expect(builder.build({}, answer({ listingQuery: " Bateria [AA] (4) " }), none).description).toBe(
      links("Bateria+%5BAA%5D+%284%29")
    );
  });

  it("truncates the query to 200 characters", () => {
    expect(builder.build({}, answer({ listingQuery: "b".repeat(300) }), none).description).toBe(links("b".repeat(200)));
  });

  it.each([
    [{ estimate: [10, 10] }, { name: "Wycena: 289.00 zł", value: "-# 10.00 zł\\*" }],
    [{ estimate: [10, 20] }, { name: "Wycena: 289.00 zł", value: "-# 10.00 – 20.00 zł\\*" }],
    [{ estimate: [] }, { name: "Wycena: 289.00 zł", value: "\u200b" }],
    [{ sale: null }, { name: "Wycena", value: "-# 280.00 zł\\*" }],
  ])("builds the sale field of %j without offers", (overrides, field) => {
    expect(builder.build({}, answer(overrides), none).fields).toEqual([field]);
  });

  it("shows the cheapest offer of each marketplace from both sites, cheapest first", () => {
    const offers = {
      ceneo: [offer(310, "empik"), offer(305, "allegro"), offer(320)],
      skapiec: [offer(299, "allegro"), offer(330, "other"), { name: "x", price: 340, marketplace: "erli" }],
      allegro: null,
    };

    expect(builder.build({}, answer(), offers).fields![0].value).toBe(
      "-# [299.00 zł](https://s.test/299), [310.00 zł](https://s.test/310), " +
        "[320.00 zł](https://s.test/320), 340.00 zł, 280.00 zł\\*"
    );
  });

  it("takes the cheaper Allegro offer whether it comes from Ceneo or from Allegro", () => {
    const offers = {
      ceneo: [{ ...offer(100, "allegro"), url: "https://ceneo.test/100" }],
      skapiec: null,
      allegro: [{ ...offer(90, "allegro"), url: "https://allegro.pl/oferta/90" }],
    };

    expect(builder.build({}, answer(), offers).fields![0].value).toBe("-# [90.00 zł](https://allegro.pl/oferta/90), 280.00 zł\\*");
  });

  it("splits long links into fields Discord accepts and drops the links past the total limit", () => {
    const ceneo = [1, 2, 3, 4, 5, 6].map((price) => ({ ...offer(price, `shop${price}`), url: "u".repeat(700) }));
    const fields = builder.build({}, answer(), { ceneo, skapiec: null, allegro: null }).fields!;

    expect(fields).toHaveLength(4);
    expect(fields[0].name).toBe("Wycena: 289.00 zł");
    expect(fields[1].name).toBe("\u200b");
    expect(fields[0].value.endsWith("),")).toBe(true);
    expect(fields[3].value.endsWith("), 5.00 zł, 6.00 zł, 280.00 zł\\*")).toBe(true);
    expect(fields.every(({ value }) => value.length <= 1024)).toBe(true);
  });

  it("leaves out the sale field without numbers", () => {
    const empty = { price: [], estimate: [], sale: null };

    expect(builder.build(alert, answer(empty), none).fields).toEqual(alert.fields);
  });
});
