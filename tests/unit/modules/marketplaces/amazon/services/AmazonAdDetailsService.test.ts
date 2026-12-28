import { describe, expect, it, vi } from "vitest";
import { AmazonAdDetailsCreateMapper } from "@/modules/marketplaces/amazon/mappers/AmazonAdDetailsCreateMapper";
import { AmazonAdDetailsRepository } from "@/modules/marketplaces/amazon/repositories/AmazonAdDetailsRepository";
import { AmazonAdDetailsService } from "@/modules/marketplaces/amazon/services/AmazonAdDetailsService";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";

describe("AmazonAdDetailsService", () => {
  it("store saves the mapped details", async () => {
    const details = { brand: "Bosch" } as AmazonDetailsOutput;
    const input = { adId: 7, brand: "Bosch" };
    const repository = { set: vi.fn().mockResolvedValue(undefined) };
    const mapper = { toCreateInput: vi.fn().mockReturnValue(input) };
    const service = new AmazonAdDetailsService(
      repository as unknown as AmazonAdDetailsRepository,
      mapper as unknown as AmazonAdDetailsCreateMapper
    );

    await service.store(7, details);

    expect(mapper.toCreateInput).toHaveBeenCalledWith(7, details);
    expect(repository.set).toHaveBeenCalledWith(input);
  });
});
