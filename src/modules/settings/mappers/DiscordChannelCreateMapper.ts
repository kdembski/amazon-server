import { DiscordChannelCreateDto } from "@/modules/settings/dtos/DiscordChannelDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { Prisma } from "@prisma/client";

export class DiscordChannelCreateMapper
  implements
    ToCreateInputMapperI<DiscordChannelCreateDto, Prisma.DiscordChannelCreateInput>
{
  toCreateInput(dto: DiscordChannelCreateDto) {
    return {
      name: dto.name,
      token: dto.token,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}
