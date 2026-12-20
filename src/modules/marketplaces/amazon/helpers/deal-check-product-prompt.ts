import {
  DEAL_CHECK_PRODUCT_DEFINITIONS,
  DEAL_CHECK_PRODUCT_INPUT,
} from "@/modules/marketplaces/amazon/helpers/deal-check-definitions";

// The product stage of the deal check: `claude -p` without tools reads the product and returns up to two search queries.
export const AMAZON_DEAL_CHECK_PRODUCT_PROMPT = `# Deal check: produkt

Odpowiadaj po polsku. Ustal, jaki dokładnie produkt kupujemy, i przygotuj zapytania do jego wyszukania.

## Wejście

${DEAL_CHECK_PRODUCT_INPUT}

## Definicje

${DEAL_CHECK_PRODUCT_DEFINITIONS}
- Wyróżniki: rzeczowniki i przymiotniki, które określają produkt, nigdy ilość, kolor ani rozmiar odzieży lub obuwia;
  wariant (\`128 GB\`) tylko, gdy mieści się w limicie słów.

## Zapytania

\`queries\`, każde maksymalnie 5 słów, bez słów ogólnych.

Pomijalna marka: tylko jedno zapytanie, nazwa produktu + wyróżniki, bez marki i kodu
(\`nocnik muzyczny\`).

W pozostałych przypadkach jedno zapytanie za każdy spełniony warunek:
- Jest kod producenta: marka + kod + wyróżniki (\`Makita DHP482RFJ wiertarko-wkrętarka\`).
- Jest marka i nazwa produktu: marka + nazwa produktu + wyróżniki (\`Tech21 EvoArt iPhone 13\`, \`Sun Baby nocnik muzyczny\`).
- Żaden warunek nie jest spełniony: pusta lista.

## Odpowiedź

Według schematu.
`;

// The answer the product stage asks `claude -p` for (--json-schema).
export const AMAZON_DEAL_CHECK_PRODUCT_SCHEMA = {
  type: "object",
  properties: {
    queries: {
      type: "array",
      items: { type: "string" },
      maxItems: 2,
      description:
        "zapytania o ten sam produkt, każde maksymalnie 5 słów, z wyróżnikami: marka + pełny kod producenta, gdy jest kod; marka + nazwa produktu, gdy jest nazwa; tylko nazwa produktu bez marki, gdy marka nieznana w Polsce lub pomijalna dla tego typu produktu (pomijalna marka); pusta lista dla produktu bez marki",
    },
  },
  required: ["queries"],
  additionalProperties: false,
};
