import { PrismaClient } from "@@prisma/PrismaClient";
import { Prisma } from "@prisma/client";

// Deletes in batches so one DELETE never holds locks on a large part of the table
export class BatchDeleter {
  private prisma;

  constructor(prisma = PrismaClient.getInstance()) {
    this.prisma = prisma;
  }

  // `table` and the columns go into the SQL as they are: pass only constants. A row with `alsoColumn` stays while
  // that column is not null and not before the date.
  async deleteOlderThan(table: string, column: string, date: Date, batchSize = 10_000, alsoColumn?: string) {
    const also = alsoColumn
      ? Prisma.sql` AND (${Prisma.raw(alsoColumn)} IS NULL OR ${Prisma.raw(alsoColumn)} < ${date})`
      : Prisma.empty;
    let total = 0;
    let deleted;

    do {
      deleted = await this.prisma.$executeRaw(
        Prisma.sql`DELETE FROM ${Prisma.raw(table)} WHERE ${Prisma.raw(column)} < ${date}${also} LIMIT ${batchSize}`
      );
      total += deleted;
    } while (deleted === batchSize);

    return total;
  }
}
