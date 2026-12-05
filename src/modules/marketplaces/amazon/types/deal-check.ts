import { APIEmbed } from "discord.js";
import { MarketOffers } from "@/modules/market-research/types/market-offer";
import { ClaudeCliRun } from "@/shared/claude/ClaudeCliService";

export interface DealCheckPrice {
  country: string;
  value: string;
  currency: string;
}

// The answer of the product stage of `claude -p`.
export interface DealCheckProductOutput {
  query: string;
  attributes: string;
  queries: string[];
  similarQuery: string;
}

// The answer of the valuation stage of `claude -p`.
export interface DealCheckValuationOutput {
  price: number[];
  estimate: number[];
  similar: number[];
  sale: number | null;
  cost: number | null;
  reasoning: string;
}

// Both stage answers; the verdict and the numbers after it are computed in code.
export interface DealCheckOutput extends DealCheckProductOutput, DealCheckValuationOutput {}

export interface DealCheckAnalysis {
  output: DealCheckOutput;
  usage: { product: ClaudeCliRun["usage"]; valuation: ClaudeCliRun["usage"] };
  sources: DealCheckSources;
}

// What the server fetched for the prompts: the parsed Amazon product page (null for a captcha) and the raw offers.
export interface DealCheckSources {
  details: string | null;
  offers: MarketOffers;
  similar: MarketOffers;
}

export type DealCheckVerdict = "KUPUJ" | "MOŻE" | "NIE";

export interface DealCheckAnswer extends DealCheckOutput {
  verdict: DealCheckVerdict;
  profit: number | null;
  roi: number | null;
  commission: number;
}

export interface DealCheckWaiter {
  alert: APIEmbed;
  channelId: number;
}
