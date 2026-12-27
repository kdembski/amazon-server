import _ from "lodash";
import { RuleChannel } from "@/modules/anomalies/shared/types/rule-channel.types";

// Every channel once, in the mode (dealCheck or plain) of its first rule
export const getRuleChannels = (rules: { channelId: number; dealCheck?: boolean }[]): RuleChannel[] => {
  return _.uniqBy(rules, "channelId").map(({ channelId, dealCheck = false }) => ({ channelId, dealCheck }));
};
