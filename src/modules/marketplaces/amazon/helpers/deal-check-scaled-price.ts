// Below 1, so each further piece is worth less than the previous one.
const QUANTITY_EXPONENT = 0.9;

// The price of an offer for `quantity` pieces of the product.
export const getScaledPrice = (price: number, offerQuantity: number, quantity: number) => {
  return price * (quantity / offerQuantity) ** QUANTITY_EXPONENT;
};
