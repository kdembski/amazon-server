import _ from "lodash";
import { AmazonAdBatchDto, AmazonAdBatchPriceDto } from "@/modules/marketplaces/amazon/dtos/AmazonAdDtos";
import { isRecord } from "@/shared/common/helpers/is-record";
import { HttpError } from "@/shared/http/HttpError";
import { isId } from "@/shared/http/helpers/is-id";

type Item = { id: number; prices: unknown[]; missingRouteIds?: unknown };

export class AmazonAdBatchValidator {
  // The scraper drops a batch answered with 400, so invalid parts are only left out and returned as `skipped`
  validate(body: unknown): { batch: AmazonAdBatchDto; skipped: unknown[] } {
    if (!isRecord(body) || !Array.isArray(body.prices) || !Array.isArray(body.deleted)) {
      throw new HttpError(400, "prices and deleted must be arrays");
    }

    const [deleted, skippedIds] = _.partition(body.deleted as unknown[], isId);
    const [items, skippedItems] = _.partition(body.prices as unknown[], (item): item is Item => this.isItem(item));
    const skipped = [...skippedIds, ...skippedItems];

    const prices = items.map(({ id, prices, missingRouteIds = [] }) => {
      const [valid, invalid] = _.partition(prices, (price): price is AmazonAdBatchPriceDto => this.isPrice(price));
      const [routeIds, invalidIds] = _.partition(_.castArray<unknown>(missingRouteIds), isId);
      skipped.push(...invalid.map((price) => ({ id, price })), ...invalidIds.map((routeId) => ({ id, routeId })));

      return { id, prices: valid.map((price) => this.toPrice(price)), missingRouteIds: routeIds };
    });

    return { batch: { prices, deleted }, skipped };
  }

  private isItem(item: unknown): item is Item {
    return isRecord(item) && isId(item.id) && Array.isArray(item.prices);
  }

  private isPrice(price: unknown): price is AmazonAdBatchPriceDto {
    return isRecord(price) && isId(price.countryId) && Number.isFinite(price.value) && (price.value as number) > 0;
  }

  private toPrice({ countryId, value, shippedByAmazon }: AmazonAdBatchPriceDto): AmazonAdBatchPriceDto {
    return { countryId, value, shippedByAmazon };
  }
}
