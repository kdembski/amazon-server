import { APIEmbed } from "discord.js";
import { AmazonDetailsOutput } from "@/modules/on-demand/types/on-demand-output";
import { SearchOffers } from "@/modules/on-demand/types/search-offer";
import { ClaudeCliRun } from "@/shared/claude/ClaudeCliService";

export interface DealCheckPrice {
  value: number;
  currency: string;
}

// The answer of the product stage of `claude -p`.
export interface DealCheckProductOutput {
  listingQuery: string;
  attributes: string;
  marketQuery: DealCheckMarketQuery | null;
}

// A price comparison search: the scrapers drop offers whose names lack any of the required words or have an excluded one.
export interface DealCheckMarketQuery {
  query: string;
  requiredWords: string[];
  excludedWords: string[];
}

// The answer of the valuation stage of `claude -p`.
export interface DealCheckValuationOutput {
  price: number[];
  estimate: number[];
  sale: number | null;
  reasoning: string;
}

export interface DealCheckOutput extends DealCheckProductOutput, DealCheckValuationOutput {}

export interface DealCheckAnalysis {
  output: DealCheckOutput;
  usage: { product: ClaudeCliRun["usage"]; valuation: ClaudeCliRun["usage"] };
  sources: DealCheckSources;
}

// What the server fetched for the prompts: the Amazon product attributes (null when fetching them failed or the page
// was missing) and the raw offers.
export interface DealCheckSources {
  details: AmazonDetailsOutput | null;
  offers: SearchOffers;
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
