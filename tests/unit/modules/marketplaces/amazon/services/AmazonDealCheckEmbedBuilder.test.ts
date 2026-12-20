import { describe, expect, it } from "vitest";
import { AmazonDealCheckEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckEmbedBuilder";
import { DealCheckAnswer, DealCheckOffer } from "@/modules/marketplaces/amazon/types/deal-check";

const answer = (overrides: Partial<DealCheckAnswer> = {}): DealCheckAnswer => ({
  verdict: "KUPUJ",
  queries: ["bosch gsr"],
  quantity: 1,
  price: 294,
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
const offer = (price: number, marketplace = "allegro"): DealCheckOffer => ({
  name: "Bosch",
  price,
  marketplace,
  url: `https://s.test/${price}`,
  site: "Ceneo",
});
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
    expect(builder.build(alert, answer(), [offer(299)])).toEqual({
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
    expect(builder.build(alert, answer({ verdict }), []).author).toEqual({ name });
  });

  it("encodes the first query in the Allegro listing and the Google search links", () => {
    expect(builder.build({}, answer({ queries: [" Bateria [AA] (4) ", "Inne"] }), []).description).toBe(
      links("Bateria+%5BAA%5D+%284%29")
    );
  });

  it("truncates the query to 200 characters", () => {
    expect(builder.build({}, answer({ queries: ["b".repeat(300)] }), []).description).toBe(links("b".repeat(200)));
  });

  it("searches for the alert's title without a query and leaves out the links without either", () => {
    expect(builder.build(alert, answer({ queries: [] }), []).description).toBe(`B000TEST01${gap}${links("Bosch+drill")}`);
    expect(builder.build({}, answer({ queries: [] }), []).description).toBe("");
  });

  it.each([
    [{ estimate: [10, 10] }, { name: "Wycena: 289.00 zł", value: "-# 10.00 zł\\*" }],
    [{ estimate: [10, 20] }, { name: "Wycena: 289.00 zł", value: "-# 10.00 – 20.00 zł\\*" }],
    [{ estimate: [] }, { name: "Wycena: 289.00 zł", value: "​" }],
    [{ sale: null }, { name: "Wycena", value: "-# 280.00 zł\\*" }],
  ])("builds the sale field of %j without offers", (overrides, field) => {
    expect(builder.build({}, answer(overrides), []).fields).toEqual([field]);
  });

  it("shows every offer, cheapest first, also several of one marketplace", () => {
    const offers = [offer(310, "empik"), offer(305), offer(299), { name: "x", price: 340, site: "Skąpiec" }];

    expect(builder.build({}, answer(), offers).fields![0].value).toBe(
      "-# [299.00 zł](https://s.test/299), [305.00 zł](https://s.test/305), " +
        "[310.00 zł](https://s.test/310), 340.00 zł, 280.00 zł\\*"
    );
  });

  it("splits long links into fields Discord accepts and drops the links past the total limit", () => {
    const offers = [1, 2, 3, 4, 5, 6].map((price) => ({ ...offer(price), url: "u".repeat(700) }));
    const fields = builder.build({}, answer(), offers).fields!;

    expect(fields).toHaveLength(4);
    expect(fields[0].name).toBe("Wycena: 289.00 zł");
    expect(fields[1].name).toBe("​");
    expect(fields[0].value.endsWith("),")).toBe(true);
    expect(fields[3].value.endsWith("), 5.00 zł, 6.00 zł, 280.00 zł\\*")).toBe(true);
    expect(fields.every(({ value }) => value.length <= 1024)).toBe(true);
  });

  it("leaves out the sale field without numbers", () => {
    const empty = { price: null, estimate: [], sale: null };

    expect(builder.build(alert, answer(empty), []).fields).toEqual(alert.fields);
  });
});
