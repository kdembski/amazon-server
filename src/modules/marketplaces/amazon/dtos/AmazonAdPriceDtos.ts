import { Prisma } from "@prisma/client";

export interface AmazonAdPriceCreateDto {
  value: number;
  adId: number;
  countryId: number;
  shippedByAmazon?: boolean;
}

export type AmazonAdPriceSelectDto = Prisma.AmazonAdPriceGetPayload<{
  select: {
    adId: true;
    countryId: true;
    value: true;
    shippedByAmazon: true;
    createdAt: true;
    country: {
      select: {
        tld: true;
        active: true;
        country: {
          select: { id: true; name: true; code: true; currencyId: true; currency: true };
        };
      };
    };
  };
}>;
