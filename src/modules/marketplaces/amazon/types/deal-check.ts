import { APIEmbed } from "discord.js";
import { MarketOffers } from "@/modules/market-research/types/market-offer";
import { ClaudeCliRun } from "@/shared/claude/ClaudeCliService";

export interface DealCheckPrice {
  value: string;
  currency: string;
}

// The answer of the product stage of `claude -p`.
export interface DealCheckProductOutput {
  query: string;
  attributes: string;
  queries: string[];
}

// The answer of the valuation stage of `claude -p`.
export interface DealCheckValuationOutput {
  price: number[];
  estimate: number[];
  sale: number | null;
  reasoning: string;
}

// Both stage answers; the cost, the verdict and the numbers after it are computed in code.
export interface DealCheckOutput extends DealCheckProductOutput, DealCheckValuationOutput {
  cost: number | null;
}

export interface DealCheckAnalysis {
  output: DealCheckOutput;
  usage: { product: ClaudeCliRun["usage"]; valuation: ClaudeCliRun["usage"] };
  sources: DealCheckSources;
}

// What the server fetched for the prompts: the parsed Amazon product page (null for a captcha) and the raw offers.
export interface DealCheckSources {
  details: string | null;
  offers: MarketOffers;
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
