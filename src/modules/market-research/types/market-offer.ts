export interface MarketOffer {
  name: string;
  price: number;
  offers?: number;
}

// null when every search of the site failed.
export interface MarketOffers {
  ceneo: MarketOffer[] | null;
  skapiec: MarketOffer[] | null;
}
