import { APIEmbed } from "discord.js";

export interface DealCheckPrice {
  country: string;
  value: string;
  currency: string;
}

// The answer of `claude -p`; the verdict and the numbers after it are computed in code.
export interface DealCheckOutput {
  query: string;
  attributes: string;
  price: number[];
  estimate: number[];
  similar: number[];
  sale: number | null;
  cost: number | null;
  reasoning: string;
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
