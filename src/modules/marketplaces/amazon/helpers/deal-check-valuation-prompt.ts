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

1. **Weryfikacja ofert.** Wybierz oferty tego samego produktu, z tych samych ofert zostaw jedną; ich numery wpisz do
   \`offers\` i dalej bazuj tylko na nich.
2. **Cena z ofert.** Dla każdej oferty z \`offers\`:
   - ilość się zgadza: weź jej cenę bez zmian;
   - ilość się różni: przelicz cenę proporcjonalnie na ilość produktu z Amazona i podaj przeliczenie w \`reasoning\`;
   - pozostałe dopuszczalne różnice nie zmieniają ceny.
   \`price\`: średnia ważona tych cen; oferta ze sklepu Allegro ma wagę 2, pozostałe wagę 1. \`price\` = \`null\` tylko, gdy
   \`offers\` jest puste.
3. **Szacunek.** \`estimate\`: zawsze oszacuj typową cenę sprzedaży w Polsce z wiedzy o produkcie, marce i kategorii:
   cena lub przedział.
4. **Cena sprzedaży.** \`sale\`: szacunek (przedział jako jego środek) przesunięty w stronę \`price\`, tym bliżej
   \`price\`, im więcej ofert w \`offers\`; gdy \`price\` = \`null\`, \`sale\` = szacunek. Gdy produkt z Amazona ma
   \`Stan: używany\`, odpowiednio obniż \`sale\` i podaj obniżkę w \`reasoning\`.

## Odpowiedź

Według schematu; kwoty jako liczby, bez dopisków poza \`reasoning\`. \`reasoning\`: 2-4 zdania o ofertach z wejścia,
podstawie szacunku, wagach i przeliczeniach.
`;

const number = (description: string) => ({ type: ["number", "null"], description });

// The answer the valuation stage asks `claude -p` for (--json-schema).
export const AMAZON_DEAL_CHECK_VALUATION_SCHEMA = {
  type: "object",
  properties: {
    offers: {
      type: "array",
      items: { type: "integer" },
      description: "numery ofert tego samego produktu bez powtórzeń tej samej oferty; [] gdy żadna",
    },
    price: number(
      "cena z ofert w zł: średnia ważona cen ofert z offers, przeliczonych na ilość produktu; null gdy offers puste"
    ),
    estimate: {
      type: "array",
      items: { type: "number" },
      minItems: 1,
      maxItems: 2,
      description: "szacunek typowej ceny w Polsce na podstawie wiedzy, w zł: [cena] albo przedział [od, do]",
    },
    sale: number("cena sprzedaży w zł: szacunek przesunięty w stronę price; szacunek, gdy price = null"),
    reasoning: { type: "string", description: "krótkie uzasadnienie ceny sprzedaży" },
  },
  required: ["offers", "price", "estimate", "sale", "reasoning"],
  additionalProperties: false,
};
