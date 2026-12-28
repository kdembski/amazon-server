import {
  DealCheckFilterOutput,
  DealCheckProductOutput,
  DealCheckUnit,
  DealCheckValuationOutput,
} from "@/modules/marketplaces/amazon/types/deal-check.types";

const MIN_REASONING_WORDS = 3;
const MAX_PERCENT = 100;
const UNITS: DealCheckUnit[] = ["szt.", "g", "ml"];

export class AmazonDealCheckOutputValidator {
  isProductOutput(output: unknown): output is DealCheckProductOutput {
    const { queries } = (output ?? {}) as Partial<DealCheckProductOutput>;
    return this.isArrayOf(queries, "string");
  }

  isFilterOutput(output: unknown): output is DealCheckFilterOutput {
    const { offers } = (output ?? {}) as Partial<DealCheckFilterOutput>;
    return Array.isArray(offers) && offers.every((item) => Number.isInteger(item));
  }

  isValuationOutput(output: unknown): output is DealCheckValuationOutput {
    const { offers, quantity, unit, estimate, reasoning } = (output ?? {}) as Partial<DealCheckValuationOutput>;
    return (
      Array.isArray(offers) &&
      offers.every((item) => {
        return (
          Number.isInteger(item?.offer) &&
          this.isQuantity(item.quantity) &&
          this.isPercent(item.match) &&
          this.isPercent(item.quality)
        );
      }) &&
      this.isQuantity(quantity) &&
      UNITS.includes(unit as DealCheckUnit) &&
      this.isArrayOf(estimate, "number") &&
      typeof reasoning === "string" &&
      this.isSentence(reasoning)
    );
  }

  // The valuation stage sometimes answers with a placeholder reasoning ("placeholder", "x", "Brak.").
  private isSentence(text: string) {
    return text.trim().split(/\s+/).length >= MIN_REASONING_WORDS;
  }

  // Prices are divided by it
  private isQuantity(value: unknown) {
    return typeof value === "number" && value > 0;
  }

  private isPercent(value: unknown) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_PERCENT;
  }

  private isArrayOf(value: unknown, type: "string" | "number") {
    return Array.isArray(value) && value.every((item) => typeof item === type);
  }
}
