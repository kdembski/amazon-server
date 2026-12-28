import { Site } from "@prisma/client";
import { EMOJIS } from "@/modules/marketplaces/amazon/helpers/discord-emojis";

interface DealCheckSite {
  site: Site;
  label: string;
  icon: { name: string; id: string };
  recentlyBoughtDays?: number;
}

// The searched sites in search order; `label` names a site in the prompts and in the stored offers.
// Allegro counts buyers in 30 days, Ceneo pieces in 90 days; Skąpiec has no count.
export const DEAL_CHECK_SITES: DealCheckSite[] = [
  { site: "ceneo", label: "Ceneo", icon: EMOJIS.ceneo, recentlyBoughtDays: 90 },
  { site: "skapiec", label: "Skąpiec", icon: EMOJIS.skapiec },
  { site: "allegro", label: "Allegro", icon: EMOJIS.allegro, recentlyBoughtDays: 30 },
];

export const getDealCheckSite = (label: string) => DEAL_CHECK_SITES.find((site) => site.label === label);
