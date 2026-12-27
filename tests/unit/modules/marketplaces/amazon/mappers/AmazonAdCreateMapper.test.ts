import { describe, expect, it } from "vitest";
import { AmazonAdCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdCreateMapper";
import { FIXED_DATE } from "@tests/support/factories";
import { useFixedTime } from "@tests/support/fixed-time";

useFixedTime();

describe("AmazonAdCreateMapper", () => {
  it("maps the dto to a create input", () => {
    const input = new AmazonAdCreateMapper().toCreateInput({
      asin: "A1",
      name: "Drill",
      image: "img",
      categoryName: "tools",
    });

    expect(input).toStrictEqual({
      asin: "A1",
      name: "Drill",
      excluded: null,
      image: "img",
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
      category: {
        connectOrCreate: {
          where: { name: "tools" },
          create: { name: "tools", createdAt: FIXED_DATE, updatedAt: FIXED_DATE },
        },
      },
    });
  });

  it("maps the dto to a row of a create many input", () => {
    const input = new AmazonAdCreateMapper().toCreateManyInput(
      { asin: "A1", name: "Drill", image: "img", categoryName: "tools" },
      7
    );

    expect(input).toStrictEqual({
      asin: "A1",
      name: "Drill",
      image: "img",
      excluded: null,
      categoryId: 7,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });
});
