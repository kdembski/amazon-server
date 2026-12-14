import { describe, expect, it } from "vitest";
import { AmazonAdPriceController } from "@/modules/marketplaces/amazon/controllers/AmazonAdPriceController";
import { AmazonAdPriceService } from "@/modules/marketplaces/amazon/services/AmazonAdPriceService";
import { CreatableController } from "@/shared/crud/controllers/CreatableController";

describe("AmazonAdPriceController", () => {
  it("composes the creatable controller", () => {
    const service = {
      creatable: {},
    } as unknown as AmazonAdPriceService;

    const controller = new AmazonAdPriceController(service);

    expect(controller.creatable).toBeInstanceOf(CreatableController);
  });
});
