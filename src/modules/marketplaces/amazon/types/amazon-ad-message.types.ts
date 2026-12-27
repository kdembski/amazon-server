// The parts of an ad's Discord message: header above the title, details under it (the ASIN by default), one text per
// country block and per section, and the query of the search buttons.
export interface AmazonAdMessage {
  header?: string;
  details?: string[];
  countries: string[];
  sections?: string[];
  query?: string;
}
