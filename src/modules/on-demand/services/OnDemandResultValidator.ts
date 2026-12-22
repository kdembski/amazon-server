import { OnDemandResult } from "@/modules/on-demand/dtos/OnDemandDtos";
import { OnDemandType } from "@/modules/on-demand/types/on-demand-type";
import { HttpError } from "@/shared/http/HttpError";

export class OnDemandResultValidator {
  // A bad output fails only its item, so the other results of the batch still reach their deal checks.
  validateBatch(type: OnDemandType, body: unknown): OnDemandResult[] {
    const results = this.isRecord(body) ? body.results : undefined;
    if (!Array.isArray(results)) {
      throw new HttpError(400, "results must be an array");
    }
    return results.map((item) => this.validateResult(type, item));
  }

  private validateResult(type: OnDemandType, item: unknown): OnDemandResult {
    if (!this.isRecord(item) || typeof item.id !== "string") {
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
    if (!this.isRecord(output)) return false;
    const { quantity, used, other, ...texts } = output;
    return (
      (quantity === null || typeof quantity === "number") &&
      typeof used === "boolean" &&
      typeof other === "string" &&
      Object.values(texts).every((value) => value === null || typeof value === "string")
    );
  }

  private isSearch(output: unknown) {
    return this.isRecord(output) && Array.isArray(output.offers) && output.offers.every((offer) => this.isOffer(offer));
  }

  private isOffer(offer: unknown) {
    return (
      this.isRecord(offer) &&
      typeof offer.name === "string" &&
      typeof offer.price === "number" &&
      (offer.url === undefined || typeof offer.url === "string") &&
      (offer.image === undefined || typeof offer.image === "string") &&
      (offer.additionalImages === undefined || this.isStrings(offer.additionalImages)) &&
      (offer.rating === undefined ||
        (this.isRecord(offer.rating) &&
          typeof offer.rating.average === "number" &&
          typeof offer.rating.count === "number")) &&
      (offer.recentlyBought === undefined || typeof offer.recentlyBought === "number") &&
      (offer.offerCount === undefined || typeof offer.offerCount === "number") &&
      (offer.parameters === undefined ||
        (Array.isArray(offer.parameters) &&
          offer.parameters.every((item) => {
            return this.isRecord(item) && typeof item.name === "string" && this.isStrings(item.values);
          })))
    );
  }

  private isStrings(value: unknown) {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private itemError() {
    return new HttpError(400, "results must contain { id, status: ok | failed }");
  }
}
