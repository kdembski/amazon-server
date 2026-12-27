import { ListingPrice } from "@/modules/anomalies/shared/types/listing-price.types";

export interface AnomalyManagerI<T> {
  check(listing: T, countryPrices: ListingPrice[][]): Promise<void>;
}
