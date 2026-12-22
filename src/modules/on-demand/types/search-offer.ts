export interface SearchOfferRating {
  average: number;
  count: number;
}

// recentlyBought: Allegro buyers in 30 days, Ceneo pieces bought in 90 days; offerCount: offers (Ceneo: shops).
export interface SearchOffer {
  name: string;
  price: number;
  marketplace?: string;
  url?: string;
  image?: string;
  rating?: SearchOfferRating;
  recentlyBought?: number;
  offerCount?: number;
}
