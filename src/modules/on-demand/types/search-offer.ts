export interface SearchOfferRating {
  average: number;
  count: number;
}

export interface SearchOfferParameter {
  name: string;
  values: string[];
}

// recentlyBought: Allegro buyers in 30 days, Ceneo pieces bought in 90 days; offerCount: offers (Ceneo: shops).
export interface SearchOffer {
  name: string;
  price: number;
  marketplace?: string;
  url?: string;
  image?: string;
  additionalImages?: string[];
  rating?: SearchOfferRating;
  recentlyBought?: number;
  offerCount?: number;
  parameters?: SearchOfferParameter[];
}
