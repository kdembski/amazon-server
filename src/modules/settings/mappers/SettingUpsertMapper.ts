import { Prisma } from "@prisma/client";

export class SettingUpsertMapper {
  toCreateInput(key: string, value: unknown): Prisma.SettingCreateInput {
    return {
      key,
      value: value as Prisma.InputJsonValue,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  toUpdateInput(value: unknown): Prisma.SettingUpdateInput {
    return {
      value: value as Prisma.InputJsonValue,
      updatedAt: new Date(),
    };
  }
}
