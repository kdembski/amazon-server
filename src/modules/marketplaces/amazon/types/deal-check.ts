import { APIEmbed } from "discord.js";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output";
import { SearchOffer } from "@/modules/on-demand/types/search-offer";
import { ClaudeCliRun } from "@/shared/claude/ClaudeCliService";

export interface DealCheckPrice {
  value: number;
  currency: string;
}

// An offer found by one of the scrapers; site is the searched site (Ceneo, Skąpiec, Allegro).
export interface DealCheckOffer extends SearchOffer {
  site: string;
}

// The answer of the product stage of `claude -p`: the search query, null for a product without brand or proper name.
export interface DealCheckProductOutput {
  query: string | null;
}

// The answer of the filter stage of `claude -p`: the numbers of the offers whose names fit the product.
export interface DealCheckFilterOutput {
  offers: number[];
}

// The answer of the valuation stage of `claude -p`; offers are the numbers of the offers it priced from.
export interface DealCheckValuationOutput {
  offers: number[];
  price: number | null;
  estimate: number[];
  sale: number | null;
  reasoning: string;
}

export interface DealCheckOutput extends DealCheckProductOutput, Omit<DealCheckValuationOutput, "offers"> {}

export interface DealCheckAnalysis {
  output: DealCheckOutput;
  // The offers the valuation stage kept
  offers: DealCheckOffer[];
  usage: { product: ClaudeCliRun["usage"]; filter?: ClaudeCliRun["usage"]; valuation: ClaudeCliRun["usage"] };
  sources: DealCheckSources;
}

// What the server fetched for the prompts: the Amazon product attributes (null when fetching them failed or the page
// was missing) and every offer the scrapers found.
export interface DealCheckSources {
  details: AmazonDetailsOutput | null;
  offers: DealCheckOffer[];
}

export type DealCheckVerdict = "KUPUJ" | "MOŻE" | "NIE";

// The analysis with the numbers computed in code.
export interface DealCheckAnswer extends DealCheckOutput {
  verdict: DealCheckVerdict;
  cost: number | null;
  profit: number | null;
  roi: number | null;
  commission: number;
}

export interface DealCheckWaiter {
  alert: APIEmbed;
  channelId: number;
}
