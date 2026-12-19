export interface SearchOffer {
  name: string;
  price: number;
  marketplace?: string;
  url?: string;
  image?: string;
  offers?: number;
}

// null when the site gave no data; allegro absent when it was not asked (Ceneo or Skąpiec had offers)
export interface SearchOffers {
  ceneo: SearchOffer[] | null;
  skapiec: SearchOffer[] | null;
  allegro?: SearchOffer[] | null;
}
