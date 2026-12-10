import { HTMLElement, Node, parse, TextNode } from "node-html-parser";

export const MAX_DETAILS_LENGTH = 4000;

// Section ids differ between Amazon domains and the desktop and mobile pages; each page has some of them.
const SECTIONS: [string, string][] = [
  ["productTitle", "Tytuł"],
  ["title", "Tytuł"],
  ["bylineInfo", "Marka"],
  ["productOverview_feature_div", "Przegląd"],
  ["feature-bullets", "Cechy"],
  ["detailBullets_feature_div", "Szczegóły"],
  ["prodDetails", "Szczegóły"],
  ["attribute_item_details_content", "Szczegóły"],
  ["attribute_features_and_specs_content", "Specyfikacja"],
  ["attribute_measurements_content", "Wymiary"],
  ["attribute_style_content", "Styl"],
  ["productDescription", "Opis"],
];

// The product facts of an Amazon product page as labelled lines; null for a page without a product (captcha).
export class AmazonProductPageParser {
  getDetails(html: string): string | null {
    const root = parse(html);
    if (!root.querySelector("#productTitle, #title")) return null;

    const lines = SECTIONS.flatMap(([id, label]) => {
      const section = root.querySelector(`#${id}`);
      const text = section && this.getText(section);
      return text ? [`${label}: ${text}`] : [];
    });
    return lines.join("\n").slice(0, MAX_DETAILS_LENGTH);
  }

  isProductPage(html: string) {
    return /id=["'](productTitle|title)["']/.test(html);
  }

  private getText(section: HTMLElement) {
    section.querySelectorAll("script, style").forEach((node) => node.remove());
    return this.getWords(section).join(" ").replace(/[‎‏]/g, "").replace(/\s+/g, " ").trim();
  }

  // Text nodes one by one, so adjacent cells and list items stay separate words.
  private getWords(node: Node): string[] {
    if (node instanceof TextNode) return [node.text];
    return node.childNodes.flatMap((child) => this.getWords(child));
  }
}
