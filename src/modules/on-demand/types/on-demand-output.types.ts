import { SearchOffer } from "@/modules/on-demand/types/search-offer.types";

export interface AmazonDetailsOutput {
  brand: string | null;
  model: string | null;
  quantity: number | null;
  used: boolean;
  color: string | null;
  size: string | null;
  weight: string | null;
  capacity: string | null;
  gtin: string | null;
  other: string;
}

export interface SearchOutput {
  offers: SearchOffer[];
}
