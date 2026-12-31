import _ from "lodash";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { Prisma } from "@prisma/client";

const TEXT_LENGTH = 255;
const LONG_TEXT_LENGTH = 512;
// At most 4 bytes per character in the 65 535 bytes of a TEXT column
const OTHER_LENGTH = 16_000;
const MAX_INT = 2_147_483_647;

export class AmazonAdDetailsCreateMapper {
  // The scraper may leave out a field
  toCreateInput(adId: number, details: AmazonDetailsOutput): Prisma.AmazonAdDetailsUncheckedCreateInput {
    const now = new Date();

    return {
      adId,
      brand: this.getText(details.brand, TEXT_LENGTH),
      model: this.getText(details.model, LONG_TEXT_LENGTH),
      quantity: this.getQuantity(details.quantity),
      used: details.used,
      color: this.getText(details.color, LONG_TEXT_LENGTH),
      size: this.getText(details.size, TEXT_LENGTH),
      weight: this.getText(details.weight, TEXT_LENGTH),
      capacity: this.getText(details.capacity, TEXT_LENGTH),
      gtin: this.getText(details.gtin, TEXT_LENGTH),
      other: this.cut(details.other, OTHER_LENGTH),
      createdAt: now,
      updatedAt: now,
    };
  }

  private getText(value: string | null | undefined, length: number) {
    return value ? this.cut(value, length) : null;
  }

  private getQuantity(value: number | null | undefined) {
    return _.isInteger(value) && _.inRange(value!, 0, MAX_INT + 1) ? value! : null;
  }

  private cut(value: string, length: number) {
    return Array.from(value).slice(0, length).join("");
  }
}
