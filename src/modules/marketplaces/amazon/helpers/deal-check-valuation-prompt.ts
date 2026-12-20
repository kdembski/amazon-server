import {
  DEAL_CHECK_MATCH_DEFINITIONS,
  DEAL_CHECK_PRODUCT_DEFINITIONS,
  DEAL_CHECK_PRODUCT_INPUT,
} from "@/modules/marketplaces/amazon/helpers/deal-check-definitions";

// The valuation stage of the deal check: `claude -p` without tools prices the product from the offers the server found.
export const AMAZON_DEAL_CHECK_VALUATION_PROMPT = `# Deal check: wycena

Odpowiadaj po polsku. Ustal cenę rynkową produktu w Polsce.

## Wejście

${DEAL_CHECK_PRODUCT_INPUT} Pod danymi produktu może być jego zdjęcie, potem ponumerowane
oferty (nazwa: cena w zł, sklep, serwis; sklepu może brakować), wstępnie wybrane po nazwach, albo „brak ofert”; pod
ofertą może być jej zdjęcie.

## Definicje

${DEAL_CHECK_PRODUCT_DEFINITIONS}
${DEAL_CHECK_MATCH_DEFINITIONS}
- To samo na zdjęciu: ten sam przedmiot na zdjęciu oferty i zdjęciu z Amazona, z dopuszczalnymi różnicami; brak zdjęcia
  niczego nie wyklucza. Ten sam produkt musi też być tym samym na zdjęciu; co innego na zdjęciu to inny produkt.
- Ta sama oferta: ten sam produkt, ta sama cena i ten sam sklep; serwis nie ma znaczenia.
## Kroki

1. **Weryfikacja ofert.** Wybierz oferty tego samego produktu, z tych samych ofert zostaw jedną; wpisz je do \`offers\`.
2. **Ilość.** \`quantity\`: ilość produktu z Amazona ze szczegółów lub tytułu; 1, gdy produkt nie ma ilości. Dla każdej
   oferty z \`offers\` podaj jej ilość w tej samej jednostce (sztuki, g, ml); gdy nazwa oferty jej nie podaje, przyjmij
   ilość produktu z Amazona.
3. **Szacunek.** \`estimate\`: zawsze oszacuj typową cenę sprzedaży w Polsce z wiedzy o produkcie, marce i kategorii:
   cena lub przedział.

## Odpowiedź

Według schematu; liczby bez dopisków poza \`reasoning\`. \`reasoning\`: 2-4 zdania o ofertach z wejścia, ich ilościach i
podstawie szacunku.
`;

// The answer the valuation stage asks `claude -p` for (--json-schema).
export const AMAZON_DEAL_CHECK_VALUATION_SCHEMA = {
  type: "object",
  properties: {
    offers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          offer: { type: "integer", description: "numer oferty" },
          quantity: { type: "number", description: "ilość w ofercie w jednostce quantity" },
        },
        required: ["offer", "quantity"],
        additionalProperties: false,
      },
      description: "oferty tego samego produktu bez powtórzeń tej samej oferty; [] gdy żadna",
    },
    quantity: { type: "number", description: "ilość produktu z Amazona: sztuki, g lub ml; 1 gdy brak ilości" },
    estimate: {
      type: "array",
      items: { type: "number" },
      minItems: 1,
      maxItems: 2,
      description: "szacunek typowej ceny w Polsce na podstawie wiedzy, w zł: [cena] albo przedział [od, do]",
    },
    reasoning: { type: "string", description: "krótkie uzasadnienie wyboru ofert, ilości i szacunku" },
  },
  required: ["offers", "quantity", "estimate", "reasoning"],
  additionalProperties: false,
};
