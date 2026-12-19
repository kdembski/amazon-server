export interface SearchOffer {
  name: string;
  price: number;
  marketplace?: string;
  url?: string;
  offers?: number;
}

// null when the site gave no data
export interface SearchOffers {
  ceneo: SearchOffer[] | null;
  skapiec: SearchOffer[] | null;
  allegro: SearchOffer[] | null;
}
