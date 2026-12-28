import _ from "lodash";
import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";

export class AmazonAdDetailsRepository {
  private delegate;

  constructor(prisma = PrismaClient.getInstance()) {
    this.delegate = prisma.amazonAdDetails;
  }

  async set(data: Prisma.AmazonAdDetailsUncheckedCreateInput) {
    await this.delegate.upsert({
      where: { adId: data.adId },
      create: data,
      update: _.omit(data, ["adId", "createdAt"]),
    });
  }
}
