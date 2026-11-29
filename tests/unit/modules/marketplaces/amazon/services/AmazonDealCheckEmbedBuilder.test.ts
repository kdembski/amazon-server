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
  shipping: 8.5,
  reasoning: "",
  ...overrides,
});

describe("AmazonDealCheckEmbedBuilder", () => {
  const builder = new AmazonDealCheckEmbedBuilder();

  it("builds the verdict, the parameters, the search links and the sale and profit fields", () => {
    expect(builder.build(answer())).toEqual({
      description:
        "### ✅  KUPUJ\nBosch GSR\n" +
        "-# [Allegro](https://allegro.pl/listing?string=bosch+gsr&order=p) · " +
        "[Google](https://www.google.com/search?q=bosch+gsr)",
      fields: [
        { name: "Wycena", value: "**289.00 zł**\n-# 289.00 – 299.90 zł, 280.00 zł\\*", inline: true },
        { name: "Zysk", value: "**+167.81 zł**\n-# ROI: 188%, prowizja: 11%, wysyłka: 8.50 zł", inline: true },
      ],
    });
  });

  it.each([
    ["MOŻE", "### ❔ MOŻE"],
    ["NIE", "### ❌  NIE"],
  ] as const)("heads %s with %s", (verdict, heading) => {
    expect(builder.build(answer({ verdict })).description).toMatch(new RegExp(`^${heading}\n`));
  });

  it("encodes the query in the Allegro listing and the Google search links", () => {
    expect(builder.build(answer({ attributes: " ", query: " Bateria [AA] (4) " })).description).toBe(
      "### ✅  KUPUJ\n-# [Allegro](https://allegro.pl/listing?string=Bateria+%5BAA%5D+%284%29&order=p) · " +
        "[Google](https://www.google.com/search?q=Bateria+%5BAA%5D+%284%29)"
    );
  });

  it("truncates the lines after the verdict to 700 characters", () => {
    expect(builder.build(answer({ attributes: "b".repeat(800) })).description).toBe(
      `### ✅  KUPUJ\n${"b".repeat(700)}`
    );
  });

  it.each([
    [{ price: [10, 10], estimate: [] }, "**289.00 zł**\n-# 10.00 zł"],
    [{ price: [], estimate: [] }, "**289.00 zł**"],
    [{ sale: null, price: [] }, "-# 280.00 zł\\*"],
  ])("builds the sale field of %j", (overrides, value) => {
    expect(builder.build(answer(overrides)).fields![0]).toEqual({ name: "Wycena", value, inline: true });
  });

  it("signs a loss in the profit field", () => {
    expect(builder.build(answer({ profit: -8.5, roi: -17 })).fields![1]).toEqual({
      name: "Zysk",
      value: "**-8.50 zł**\n-# ROI: -17%, prowizja: 11%, wysyłka: 8.50 zł",
      inline: true,
    });
  });

  it("leaves out the fields without numbers", () => {
    const empty = { price: [], estimate: [], sale: null, cost: null, profit: null, roi: null };

    expect(builder.build(answer(empty)).fields).toEqual([]);
  });
});
