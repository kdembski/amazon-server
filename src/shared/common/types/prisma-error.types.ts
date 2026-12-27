export enum PrismaErrorCode {
  UniqueConstraint = "P2002",
  ForeignKeyConstraint = "P2003",
}

export interface PrismaLikeError {
  code?: unknown;
  errorCode?: unknown;
  meta?: { driverAdapterError?: { cause?: { code?: unknown; constraint?: { index?: string } } } };
}
