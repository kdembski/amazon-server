import {
  DEAL_CHECK_PRODUCT_DEFINITIONS,
  DEAL_CHECK_PRODUCT_INPUT,
} from "@/modules/marketplaces/amazon/helpers/deal-check-definitions";

// The valuation stage of the deal check: `claude -p` without tools prices the product from the offers the server found.
export const AMAZON_DEAL_CHECK_VALUATION_PROMPT = `# Deal check: wycena

Odpowiadaj po polsku. Ustal cenę rynkową produktu w Polsce.

## Wejście

${DEAL_CHECK_PRODUCT_INPUT} Produkt w \`<produkt>\`, potem oferty wstępnie wybrane po
zdjęciach, każda w \`<oferta nr>\` (nazwa, cena w zł, sklep, serwis; sklepu może brakować), albo „brak ofert”. Zdjęcie,
gdy jest, stoi w tagu swojego produktu lub oferty.

## Definicje

${DEAL_CHECK_PRODUCT_DEFINITIONS}
- Dopuszczalne różnice: kolor, opakowanie, rozmiar odzieży lub obuwia, ilość.
- Ten sam produkt: ta sama marka i kod producenta, a gdy kodu brak, ta sama marka i nazwa produktu; przy pomijalnej
  marce ta sama nazwa produktu i wariant, dowolna pomijalna marka i kod; zdjęcie oferty, gdy jest, zgadza się ze
  zdjęciem produktu z Amazona; może mieć dopuszczalne różnice.
- Inny produkt: inna marka (poza pomijalną), kod producenta (poza pomijalną marką) lub nazwa produktu, inny wariant,
  zestaw z innymi produktami, albo zamiennik, akcesorium lub część do produktu.
- Ta sama oferta: ten sam produkt, ta sama cena i ten sam sklep; serwis nie ma znaczenia.

## Kroki

1. **Weryfikacja ofert.** Wybierz do trzech najtańszych ofert tego samego produktu, bez duplikatów (tych samych
   ofert); wpisz je do \`offers\`.
2. **Ilość.** \`quantity\`: ilość produktu z Amazona ze szczegółów lub tytułu, a gdy jej tam brak, ze zdjęcia; 1, gdy
   produkt nie ma ilości. Dla każdej oferty z \`offers\` podaj jej ilość w tej samej jednostce (sztuki, g, ml) z nazwy, a
   gdy jej tam brak, ze zdjęcia; gdy zdjęcie też jej nie pokazuje, przyjmij ilość produktu z Amazona. Na zdjęciu licz
   sztuki w zestawie, nie ujęcia, warianty kolorów ani rekwizyty.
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
      maxItems: 3,
      description: "do trzech najtańszych ofert tego samego produktu bez powtórzeń tej samej oferty; [] gdy żadna",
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
