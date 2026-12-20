import {
  DEAL_CHECK_MATCH_DEFINITIONS,
  DEAL_CHECK_PRODUCT_DEFINITIONS,
  DEAL_CHECK_PRODUCT_INPUT,
} from "@/modules/marketplaces/amazon/helpers/deal-check-definitions";

// The filter stage of the deal check: `claude -p` without tools keeps the offers whose names fit the product.
export const AMAZON_DEAL_CHECK_FILTER_PROMPT = `# Deal check: filtr ofert

Odpowiadaj po polsku. Z ofert znalezionych wybierz te, które mogą być tym samym produktem co produkt z Amazona; dalej trafią do wyceny ze zdjęciami.

## Wejście

${DEAL_CHECK_PRODUCT_INPUT} Pod nimi ponumerowane nazwy ofert.

## Definicje

${DEAL_CHECK_PRODUCT_DEFINITIONS}
${DEAL_CHECK_MATCH_DEFINITIONS}

## Zasady

- Odrzuć ofertę, gdy nazwa wskazuje inny produkt, w tym inny wariant wyraźnie podany w nazwie (\`128 GB\` zamiast
  \`256 GB\`, \`55"\` zamiast \`65"\`).
- Zostaw ofertę, gdy nazwa może opisywać ten sam produkt, także gdy brak w niej kodu, koloru, wariantu lub ilości.
- Nazwy ofert są skrócone i niedokładne: odrzucaj tylko przy wyraźnej różnicy.

## Odpowiedź

Według schematu: numery zostawionych ofert; \`[]\`, gdy żadna nie pasuje.
`;

// The answer the filter stage asks `claude -p` for (--json-schema).
export const AMAZON_DEAL_CHECK_FILTER_SCHEMA = {
  type: "object",
  properties: {
    offers: {
      type: "array",
      items: { type: "integer" },
      description: "numery ofert, które mogą być tym samym produktem; [] gdy żadna",
    },
  },
  required: ["offers"],
  additionalProperties: false,
};
