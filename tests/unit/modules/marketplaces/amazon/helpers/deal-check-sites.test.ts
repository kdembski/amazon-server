import { describe, expect, it } from "vitest";
import { getDealCheckSite } from "@/modules/marketplaces/amazon/helpers/deal-check-sites";

describe("getDealCheckSite", () => {
  it("finds a searched site by its label", () => {
    expect(getDealCheckSite("Skąpiec")).toMatchObject({ site: "skapiec", icon: { name: "skapiec" } });
    expect(getDealCheckSite("eBay")).toBeUndefined();
  });
});
