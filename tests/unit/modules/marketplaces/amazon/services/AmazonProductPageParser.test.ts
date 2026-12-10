import { describe, expect, it } from "vitest";
import { AmazonProductPageParser, MAX_DETAILS_LENGTH } from "@/modules/marketplaces/amazon/services/AmazonProductPageParser";

describe("AmazonProductPageParser", () => {
  const parser = new AmazonProductPageParser();

  it("returns null without a title", () => {
    expect(parser.getDetails("<html><form action='/errors/validateCaptcha'></form></html>")).toBeNull();
  });

  it("recognises a product page by its title", () => {
    expect(parser.isProductPage('<span id="productTitle">A</span>')).toBe(true);
    expect(parser.isProductPage("<h1 id='title'>A</h1>")).toBe(true);
    expect(parser.isProductPage("<form action='/errors/validateCaptcha'></form>")).toBe(false);
  });

  it("joins the sections in order with their labels", () => {
    const html = `
      <div id="productDescription"><p>Cicha &amp; szybka</p></div>
      <span id="productTitle">  Logitech MX Master 3S  </span>
      <a id="bylineInfo">Visit the Logitech Store</a>
      <div id="feature-bullets"><ul><li>8K DPI</li><li>USB-C</li></ul><script>var x = 1;</script></div>
      <div id="detailBullets_feature_div"><ul><li><span><span>Numer modelu &#x200f; : &#x200e;</span><span>910-006559</span></span></li></ul><style>.a{}</style></div>
    `;

    expect(parser.getDetails(html)).toBe(
      [
        "Tytuł: Logitech MX Master 3S",
        "Marka: Visit the Logitech Store",
        "Cechy: 8K DPI USB-C",
        "Szczegóły: Numer modelu : 910-006559",
        "Opis: Cicha & szybka",
      ].join("\n")
    );
  });

  it("reads the overview and product details tables", () => {
    const html = `<span id="productTitle">T</span>
      <div id="productOverview_feature_div"><table><tr><td>Marka</td><td>Logitech</td></tr></table></div>
      <div id="prodDetails"><table><tr><th>Liczba sztuk</th><td>2</td></tr></table></div>`;

    expect(parser.getDetails(html)).toBe("Tytuł: T\nPrzegląd: Marka Logitech\nSzczegóły: Liczba sztuk 2");
  });

  it("reads the title and attribute sections of the mobile page", () => {
    const html = `<h1 id="title"><span>Logitech MX Master 3S</span></h1>
      <div id="attribute_item_details_content"><table><tr><td>Numer modelu</td><td>910-006557</td></tr></table></div>
      <div id="attribute_features_and_specs_content"><span>Liczba przycisków</span><span>7</span></div>
      <div id="attribute_measurements_content"><span>Liczba sztuk</span><span>1</span></div>
      <div id="attribute_style_content"><span>Kolor</span><span>Grafitowa</span></div>`;

    expect(parser.getDetails(html)).toBe(
      [
        "Tytuł: Logitech MX Master 3S",
        "Szczegóły: Numer modelu 910-006557",
        "Specyfikacja: Liczba przycisków 7",
        "Wymiary: Liczba sztuk 1",
        "Styl: Kolor Grafitowa",
      ].join("\n")
    );
  });

  it("skips missing and empty sections", () => {
    expect(parser.getDetails('<span id="productTitle">T</span><div id="productDescription"> </div>')).toBe("Tytuł: T");
  });

  it("caps the text", () => {
    const html = `<span id="productTitle">T</span><div id="productDescription">${"a ".repeat(5000)}</div>`;

    expect(parser.getDetails(html)).toHaveLength(MAX_DETAILS_LENGTH);
  });
});
