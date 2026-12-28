import {
  AmazonCountryRouteCreateDto,
  AmazonCountryRouteUpdateDto,
} from "@/modules/marketplaces/amazon/dtos/AmazonCountryRouteDtos";
import { HttpError } from "@/shared/http/HttpError";
import { validateOptional } from "@/shared/http/helpers/validate-optional";

const PDP_SOURCES = ["aod", "twister", "awd"];
const MIN_ROUTE_ATTEMPTS = 2;
const MAX_ROUTE_ATTEMPTS = 20;
const MAX_PROXY_TYPE_LENGTH = 15;

export class AmazonCountryRouteValidator {
  validateCreate(dto: AmazonCountryRouteCreateDto): AmazonCountryRouteCreateDto {
    return {
      countryId: this.validateCountryId(dto.countryId),
      priority: this.validatePriority(dto.priority),
      proxyType: this.validateProxyType(dto.proxyType),
      pdpSource: this.validatePdpSource(dto.pdpSource),
      maxAttempts: this.validateMaxAttempts(dto.maxAttempts),
    };
  }

  validateUpdate(dto: AmazonCountryRouteUpdateDto): AmazonCountryRouteUpdateDto {
    return {
      priority: validateOptional(dto.priority, (priority) => this.validatePriority(priority)),
      proxyType: validateOptional(dto.proxyType, (proxyType) => this.validateProxyType(proxyType)),
      pdpSource: validateOptional(dto.pdpSource, (pdpSource) => this.validatePdpSource(pdpSource)),
      maxAttempts: validateOptional(dto.maxAttempts, (maxAttempts) => this.validateMaxAttempts(maxAttempts)),
    };
  }

  private validateCountryId(countryId: unknown) {
    if (!Number.isInteger(countryId) || (countryId as number) < 1) {
      throw new HttpError(400, `Route countryId ${JSON.stringify(countryId)} must be a positive integer`);
    }
    return countryId as number;
  }

  private validatePriority(priority: unknown) {
    if (!Number.isInteger(priority)) {
      throw new HttpError(400, `Route priority ${JSON.stringify(priority)} must be an integer`);
    }
    return priority as number;
  }

  private validateProxyType(proxyType: unknown) {
    if (typeof proxyType !== "string" || !proxyType || proxyType.length > MAX_PROXY_TYPE_LENGTH) {
      throw new HttpError(400, `Route proxyType must be a string of 1-${MAX_PROXY_TYPE_LENGTH} characters`);
    }
    return proxyType;
  }

  private validatePdpSource(pdpSource: unknown) {
    if (!PDP_SOURCES.includes(pdpSource as string)) {
      throw new HttpError(400, `Route pdpSource ${JSON.stringify(pdpSource)} must be one of ${PDP_SOURCES.join(", ")}`);
    }
    return pdpSource as string;
  }

  private validateMaxAttempts(maxAttempts: unknown) {
    const valid =
      Number.isInteger(maxAttempts) &&
      (maxAttempts as number) >= MIN_ROUTE_ATTEMPTS &&
      (maxAttempts as number) <= MAX_ROUTE_ATTEMPTS;
    if (!valid) {
      throw new HttpError(
        400,
        `Route maxAttempts ${JSON.stringify(maxAttempts)} must be an integer from ${MIN_ROUTE_ATTEMPTS} to ${MAX_ROUTE_ATTEMPTS}`
      );
    }
    return maxAttempts as number;
  }
}
