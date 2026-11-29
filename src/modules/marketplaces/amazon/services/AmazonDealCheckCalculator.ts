import { DealCheckAnswer, DealCheckOutput, DealCheckVerdict } from "@/modules/marketplaces/amazon/types/deal-check";

export class AmazonDealCheckCalculator {
  // Without a sale price or a cost the listing still needs a look, so the verdict is MOŻE.
  getAnswer(output: DealCheckOutput, commission: number, shipping: number): DealCheckAnswer {
    const { sale, cost } = output;
    if (sale === null || cost === null || cost <= 0) {
      return { ...output, verdict: "MOŻE", profit: null, roi: null, commission, shipping };
    }

    const profit = sale * (1 - commission / 100) - shipping - cost;
    const roi = (profit / cost) * 100;
    return {
      ...output,
      verdict: this.getVerdict(profit, roi),
      profit: Number(profit.toFixed(2)),
      roi: Number(roi.toFixed(1)),
      commission,
      shipping,
    };
  }

  private getVerdict(profit: number, roi: number): DealCheckVerdict {
    if (profit >= 20 && roi >= 120) return "KUPUJ";
    if (profit >= 10 && roi >= 40) return "MOŻE";
    return "NIE";
  }
}
