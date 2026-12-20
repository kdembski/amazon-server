import {
  DEAL_CHECK_PRODUCT_DEFINITIONS,
  DEAL_CHECK_PRODUCT_INPUT,
} from "@/modules/marketplaces/amazon/helpers/deal-check-definitions";

// The product stage of the deal check: `claude -p` without tools reads the product and returns the search query.
export const AMAZON_DEAL_CHECK_PRODUCT_PROMPT = `# Deal check: produkt

Odpowiadaj po polsku. Ustal, jaki dokładnie produkt kupujemy, i przygotuj zapytanie do jego wyszukania.

## Wejście

${DEAL_CHECK_PRODUCT_INPUT}

## Definicje

${DEAL_CHECK_PRODUCT_DEFINITIONS}
- Wyróżniki: rzeczowniki i przymiotniki, które określają produkt, nigdy ilość, kolor ani rozmiar odzieży lub obuwia;
  wariant (\`128 GB\`) tylko, gdy mieści się w limicie słów.

## Zapytanie

\`query\`, maksymalnie 5 słów, bez słów ogólnych:
- Jest kod producenta: marka + kod + wyróżniki (\`Makita DHP482RFJ wiertarko-wkrętarka\`).
- Jest marka bez kodu: marka + nazwa produktu + wyróżniki (\`Tech21 EvoArt iPhone 13\`, \`Sun Baby nocnik muzyczny\`).
- Brak marki i nazwy własnej: \`null\`.

## Odpowiedź

Według schematu.
`;

// The answer the product stage asks `claude -p` for (--json-schema).
export const AMAZON_DEAL_CHECK_PRODUCT_SCHEMA = {
  type: "object",
  properties: {
    query: {
      type: ["string", "null"],
      description:
        "zapytanie o ten sam produkt: marka + pełny kod producenta albo marka + nazwa produktu, z wyróżnikami, maksymalnie 5 słów; null dla produktu bez marki i nazwy własnej",
    },
  },
  required: ["query"],
  additionalProperties: false,
};
