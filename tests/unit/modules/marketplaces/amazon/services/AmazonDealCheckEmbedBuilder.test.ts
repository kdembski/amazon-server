import { describe, expect, it } from "vitest";
import { AmazonDealCheckEmbedBuilder } from "@/modules/marketplaces/amazon/services/AmazonDealCheckEmbedBuilder";
import { DealCheckAnswer } from "@/modules/marketplaces/amazon/types/deal-check";

const answer = (overrides: Partial<DealCheckAnswer> = {}): DealCheckAnswer => ({
  verdict: "KUPUJ",
  query: "bosch gsr",
  attributes: "Bosch GSR",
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
const gap = "  ";
const links = (words: string) => {
  return (
    `[<:allegro:1576896536724373504> Allegro](https://allegro.pl/listing?string=${words}&order=p)${gap}` +
    `[<:google:1576896483024834650> Google](https://www.google.com/search?q=${words})`
  );
};

describe("AmazonDealCheckEmbedBuilder", () => {
  const builder = new AmazonDealCheckEmbedBuilder();

  it("adds the verdict, the search links and the sale and profit fields to the alert", () => {
    expect(builder.build(alert, answer())).toEqual({
      author: { name: "✅ KUPUJ" },
      title: "Bosch drill",
      description: `B000TEST01${gap}${links("bosch+gsr")}`,
      fields: [
        { name: "Wycena: 289.00 zł", value: "-# 289.00 – 299.90 zł, 280.00 zł\\*" },
        { name: "Zysk: +167.81 zł", value: "-# ROI: 188%, prowizja: 11%" },
        alert.fields[0],
      ],
      footer: { text: "tools" },
    });
  });

  it.each([
    ["MOŻE", "❔ MOŻE"],
    ["NIE", "❌ NIE"],
  ] as const)("names %s as the author %s", (verdict, name) => {
    expect(builder.build(alert, answer({ verdict })).author).toEqual({ name });
  });

  it("encodes the query in the Allegro listing and the Google search links", () => {
    expect(builder.build({}, answer({ query: " Bateria [AA] (4) " })).description).toBe(
      links("Bateria+%5BAA%5D+%284%29")
    );
  });

  it("truncates the query to 200 characters", () => {
    expect(builder.build({}, answer({ query: "b".repeat(300) })).description).toBe(links("b".repeat(200)));
  });

  it.each([
    [{ price: [10, 10], estimate: [] }, { name: "Wycena: 289.00 zł", value: "-# 10.00 zł" }],
    [{ price: [], estimate: [] }, { name: "Wycena: 289.00 zł", value: "​" }],
    [{ sale: null, price: [] }, { name: "Wycena", value: "-# 280.00 zł\\*" }],
  ])("builds the sale field of %j", (overrides, field) => {
    expect(builder.build({}, answer(overrides)).fields![0]).toEqual(field);
  });

  it("signs a loss in the profit field", () => {
    expect(builder.build({}, answer({ profit: -8.5, roi: -17 })).fields![1]).toEqual({
      name: "Zysk: -8.50 zł",
      value: "-# ROI: -17%, prowizja: 11%",
    });
  });

  it("leaves out the fields without numbers", () => {
    const empty = { price: [], estimate: [], sale: null, cost: null, profit: null, roi: null };

    expect(builder.build(alert, answer(empty)).fields).toEqual(alert.fields);
  });
});
