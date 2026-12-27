import { SystemLogCreateDto } from "@/shared/logging/dtos/SystemLogDtos";
import { ToCreateInputMapperI } from "@/shared/common/interfaces/ToCreateInputMapperI";
import { LogContextSanitizer } from "@/shared/logging/services/LogContextSanitizer";
import { Prisma } from "@prisma/client";

// SystemLog.source is VarChar(63)
const MAX_SOURCE_LENGTH = 63;

export class SystemLogCreateMapper
  implements ToCreateInputMapperI<SystemLogCreateDto, Prisma.SystemLogCreateInput>
{
  private sanitizer;

  constructor(sanitizer = new LogContextSanitizer()) {
    this.sanitizer = sanitizer;
  }

  toCreateInput(dto: SystemLogCreateDto) {
    return {
      level: dto.level,
      source: dto.source.slice(0, MAX_SOURCE_LENGTH),
      message: this.sanitizer.limitText(dto.message),
      context: dto.context && this.sanitizer.limitContext(dto.context),
      createdAt: new Date(),
    };
  }
}
