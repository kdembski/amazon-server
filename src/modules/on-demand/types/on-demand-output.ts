import { SearchOffer } from "@/modules/on-demand/types/search-offer";

export interface AmazonDetailsOutput {
  details: string;
}

export interface SearchOutput {
  offers: SearchOffer[];
}
