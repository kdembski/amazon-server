import { describe, expect, it, vi } from "vitest";
import { CreatableService } from "@/shared/crud/services/CreatableService";

type Dto = { name: string };
type Input = { name: string; createdAt: string };
type Model = { id: number; name: string };

const mapper = {
  toCreateInput: (dto: Dto): Input => ({ name: dto.name, createdAt: "now" }),
};

describe("CreatableService", () => {
  it("maps dto and delegates to repository.create", async () => {
    const create = vi.fn().mockResolvedValue({ id: 1, name: "a" });
    const service = new CreatableService<Dto, Input, Model>({ create }, mapper);

    const result = await service.create({ name: "a" });

    expect(create).toHaveBeenCalledWith({ name: "a", createdAt: "now" });
    expect(result).toEqual({ id: 1, name: "a" });
  });
});
