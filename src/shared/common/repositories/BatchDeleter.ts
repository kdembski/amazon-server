import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";

const DEFAULT_BATCH_SIZE = 10_000;

// Deletes in batches so one DELETE never holds locks on a large part of the table
export class BatchDeleter {
  private prisma;
  private batchSize;

  constructor(prisma = PrismaClient.getInstance(), batchSize = DEFAULT_BATCH_SIZE) {
    this.prisma = prisma;
    this.batchSize = batchSize;
  }

  // `table` and the columns go into the SQL as they are: pass only constants. A row with `alsoColumn` stays while
  // that column is not null and not before the date.
  async deleteOlderThan(table: string, column: string, date: Date, alsoColumn?: string) {
    const also = alsoColumn
      ? Prisma.sql` AND (${Prisma.raw(alsoColumn)} IS NULL OR ${Prisma.raw(alsoColumn)} < ${date})`
      : Prisma.empty;
    const where = Prisma.sql`WHERE ${Prisma.raw(column)} < ${date}${also}`;
    let total = 0;
    let deleted;

    do {
      deleted = await this.prisma.$executeRaw(
        Prisma.sql`DELETE FROM ${Prisma.raw(table)} ${where} LIMIT ${this.batchSize}`
      );
      total += deleted;
    } while (deleted === this.batchSize);

    return total;
  }
}
