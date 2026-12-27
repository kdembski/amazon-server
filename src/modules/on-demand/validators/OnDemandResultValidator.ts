import { OnDemandResultDto } from "@/modules/on-demand/dtos/OnDemandDtos";
import { OnDemandType } from "@/modules/on-demand/types/on-demand-type.types";
import { isRecord } from "@/shared/common/helpers/is-record";
import { HttpError } from "@/shared/http/HttpError";

export class OnDemandResultValidator {
  // A bad output fails only its item, so the other results of the batch still reach their deal checks.
  validateBatch(type: OnDemandType, body: unknown): OnDemandResultDto[] {
    const results = isRecord(body) ? body.results : undefined;
    if (!Array.isArray(results)) {
      throw new HttpError(400, "results must be an array");
    }

    return results.map((item) => this.validateResult(type, item));
  }

  private validateResult(type: OnDemandType, item: unknown): OnDemandResultDto {
    if (!isRecord(item) || typeof item.id !== "string") {
      throw this.itemError();
    }
    const { id, status } = item;
    if (status === "failed" && typeof item.error === "string") {
      return { id, status, error: item.error };
    }
    if (status !== "ok") {
      throw this.itemError();
    }

    const isValid = type === "details" ? this.isDetails(item.output) : this.isSearch(item.output);

    return isValid ? { id, status, output: item.output } : { id, status: "failed", error: "parse_error" };
  }

  private isDetails(output: unknown) {
    if (!isRecord(output)) return false;
    const { quantity, used, other, ...texts } = output;

    return (
      (quantity === null || typeof quantity === "number") &&
      typeof used === "boolean" &&
      typeof other === "string" &&
      Object.values(texts).every((value) => value === null || typeof value === "string")
    );
  }

  private isSearch(output: unknown) {
    return isRecord(output) && Array.isArray(output.offers) && output.offers.every((offer) => this.isOffer(offer));
  }

  private isOffer(offer: unknown) {
    return (
      isRecord(offer) &&
      typeof offer.name === "string" &&
      typeof offer.price === "number" &&
      this.isOptional(offer.url, "string") &&
      this.isOptional(offer.image, "string") &&
      (offer.additionalImages === undefined || this.isStringArray(offer.additionalImages)) &&
      (offer.rating === undefined || this.isRating(offer.rating)) &&
      this.isOptional(offer.recentlyBought, "number") &&
      this.isOptional(offer.offerCount, "number") &&
      (offer.parameters === undefined ||
        (Array.isArray(offer.parameters) && offer.parameters.every((item) => this.isParameter(item))))
    );
  }

  private isOptional(value: unknown, type: "string" | "number") {
    return value === undefined || typeof value === type;
  }

  private isRating(value: unknown) {
    return isRecord(value) && typeof value.average === "number" && typeof value.count === "number";
  }

  private isParameter(value: unknown) {
    return isRecord(value) && typeof value.name === "string" && this.isStringArray(value.values);
  }

  private isStringArray(value: unknown) {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  private itemError() {
    return new HttpError(400, "results must contain { id, status: ok | failed }");
  }
}
