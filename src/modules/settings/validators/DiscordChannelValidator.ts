import { HttpError } from "@/shared/http/HttpError";
import { isRecord } from "@/shared/common/helpers/is-record";
import { validateOptional } from "@/shared/http/helpers/validate-optional";
import {
  DiscordChannelCreateDto,
  DiscordChannelUpdateDto,
} from "@/modules/settings/dtos/DiscordChannelDtos";

const MAX_NAME_LENGTH = 63;
// <webhook id>/<webhook token>, the part of a webhook URL after /api/webhooks/
const TOKEN_PATTERN = /^\d+\/[\w-]+$/;

export class DiscordChannelValidator {
  validateCreate(dto: unknown): DiscordChannelCreateDto {
    const fields = this.validateObject(dto);
    return {
      name: this.validateName(fields.name),
      token: this.validateToken(fields.token),
    };
  }

  validateUpdate(dto: unknown): DiscordChannelUpdateDto {
    const fields = this.validateObject(dto);
    return {
      name: validateOptional(fields.name, (name) => this.validateName(name)),
      token: validateOptional(fields.token, (token) => this.validateToken(token)),
    };
  }

  private validateObject(dto: unknown) {
    if (!isRecord(dto)) {
      throw new HttpError(400, "Discord channel must be an object");
    }
    return dto;
  }

  private validateName(name: unknown) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > MAX_NAME_LENGTH) {
      throw new HttpError(400, `Discord channel name must be a string of 1 to ${MAX_NAME_LENGTH} characters`);
    }
    return name.trim();
  }

  private validateToken(token: unknown) {
    if (typeof token !== "string" || !TOKEN_PATTERN.test(token.trim())) {
      throw new HttpError(400, "Discord channel token must be the webhook URL part <id>/<token>");
    }
    return token.trim();
  }
}
