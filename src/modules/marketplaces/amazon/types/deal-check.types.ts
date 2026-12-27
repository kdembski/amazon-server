import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output.types";
import { SearchOffer } from "@/modules/on-demand/types/search-offer.types";
import { ClaudeCliRun } from "@/shared/claude/types/claude-cli.types";

export interface DealCheckPrice {
  value: number;
  currency: string;
}

// An offer found by one of the scrapers; site is the searched site (Ceneo, Skąpiec, Allegro).
export interface DealCheckOffer extends SearchOffer {
  site: string;
}

// The answer of the product stage of `claude -p`: up to two search queries.
export interface DealCheckProductOutput {
  queries: string[];
}

// The answer of the filter stage of `claude -p`: the numbers of the offers whose image is similar to the Amazon one.
export interface DealCheckFilterOutput {
  offers: number[];
}

// An offer the valuation stage kept: its 1-based number, its quantity in the unit of the product's quantity and two
// percentages from 0 to 100: how surely it is the Amazon product and the quality of the offer regardless of its price.
export interface DealCheckValuationOffer {
  offer: number;
  quantity: number;
  match: number;
  quality: number;
}

export type DealCheckUnit = "szt." | "g" | "ml";

// The answer of the valuation stage of `claude -p`; quantity is the Amazon product's, in unit like the offers'.
export interface DealCheckValuationOutput {
  offers: DealCheckValuationOffer[];
  quantity: number;
  unit: DealCheckUnit;
  estimate: number[];
  reasoning: string;
}

export interface DealCheckOutput extends DealCheckProductOutput, Omit<DealCheckValuationOutput, "offers"> {}

// An offer the valuation stage kept, with the quantity it gave and its percentages as ratings from 0 to 5 in halves.
export interface DealCheckValuedOffer extends DealCheckOffer, Omit<DealCheckValuationOffer, "offer"> {}

export interface DealCheckAnalysis {
  output: DealCheckOutput;
  // The offers the valuation stage kept
  offers: DealCheckValuedOffer[];
  usage: { product: ClaudeCliRun["usage"]; filter?: ClaudeCliRun["usage"]; valuation: ClaudeCliRun["usage"] };
  sources: DealCheckSources;
}

// What the server fetched for the prompts: the Amazon product attributes (null when fetching them failed or the page
// was missing) and every offer the scrapers found; filtered: the numbers the filter stage answered (null when it did
// not run), candidates: the numbers of the offers the valuation stage got, in its order. Numbers are 1-based in offers.
export interface DealCheckSources {
  details: AmazonDetailsOutput | null;
  offers: DealCheckOffer[];
  filtered: number[] | null;
  candidates: number[];
}

export type DealCheckVerdict = "KUPUJ" | "MOŻE" | "NIE";

// The analysis with the numbers computed in code.
export interface DealCheckAnswer extends DealCheckOutput {
  price: number | null;
  sale: number | null;
  verdict: DealCheckVerdict;
  cost: number | null;
  profit: number | null;
  roi: number | null;
  commission: number;
}

// countries: the country texts of the alert the deal check was asked for
export interface DealCheckWaiter {
  countries: string[];
  channelId: number;
}
